# Notes on fighter

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/fighter/actor/bake.ts

- What the resting body itself tells the light, worked out once on the graphics card: how much of the hall every spot can see, and the shape of the muscles below. The result is one picture: red and green = relief (green up), blue = creases between muscles (hair: single strands), alpha = how open the spot is.
- shoulder, elbow, wrist, hip, knee, ankle, pelvis, chest, neck, head. Own right side, the left one is its mirror
- the kneecap and what holds it
- belly: four pairs, the middle line, the edge toward the side
- ribs of the serratus and the oblique at the side, running down to the front
- back: the groove of the spine, two columns, shoulder blades and lats
- `MUSCLES`: muscles as soft hills on limbs: from, to and peak along the limb (0..1), angle around it (0 = front, 90 = up on an arm, outside on a leg), half width in degrees, height in metres
- `muscles`: height in metres, y: how much a crease this is
- `bakeActor`: parts: from splitActor, joints: ten places for the muscles, normal: the relief of the maker, zone: shares of the materials, mask: from paint.ts, for the way of the hair green: 1 or -1, relief: glsl that sets keep (how much of the maker's relief stays), soft (how blurred, 0..1), brawn (how strong the muscles are), lift (how far each share stands out) and deep (how wide its edges are rounded) from zone z

### What the maker drew, a little calmer, and the muscles. First the whole picture, then the body drawn flat over it, a little wider so that seams are covered

- `bakeActor.make.rim`: edges of plates and piping: the shares, a little blurred, as height in pixels
- `bakeActor.make.comb`: single strands: grains pulled along the way of the hair
- `bakeActor`:
  - all four programs at once, then the drawing, a dozen sides at a time
  - its smaller sizes are made once, after the last one

## src/fighter/actor/faces.ts

- A face that acts, for a recorded body. The files bring one resting face. Here it gets the shapes that the moods of shared/face.ts ask for: every shape is a small move of the skin around a landmark (brow, wing of the nose, corner of the mouth, jaw), measured from the eyes and from the open edge of the lips. Behind the lips come teeth, gums and a tongue. Lengths of the shapes are in steps of half the distance between the eyes: a = aside from the middle line, v = above the lips, f = in front of them.
- `OPEN`: how far the jaw turns, radians, and which part of that the files leave it open
- `UPPER`: teeth from the middle line outward, millimetres
- `SIDE`: one tooth from the gum over its front and its edge to the back: height (1 = the biting edge), and how far it stands out, millimetres
- `lipsOf`: the open edge of the lips as a ring of points in order: { ring (welded numbers), upper, lower }, or null
- `faceOf`:
  - parts: of a body, with its eyes ({ mid, r }) and where their lids end (lidsOf) found. Gives the skin its shapes (these bodies come without any) and returns the inside of the mouth as a part of its own, or null when this body has no mouth
  - a lid that rolls over the ball needs more points than a resting one
  - the upper lid unfolds over the ball down to just above the lower one, which comes up a little. Angles as in lidsOf: turn = aside from the middle of the ball, lift = above it
- `faceOf.own`: what belongs to the lower jaw, 0..1: fixed above and below the mouth, the skin between them settles in the middle. Upper and lower lip only meet around the corners
- `faceOf.si`: these faces rest with their lips apart: the jaw closes first, everything else starts from there
- `faceOf.nr`: the shapes
- `faceOf.t`: the jaw turns around a point in front of the ear; the skin of the throat gives way

### Behind the lips

- `faceOf.net`: a net of rows and columns, and the check which way its front looks
- `faceOf.m1`: one millimetre of this head, and where upper and lower teeth meet
- `faceOf.arch.len`: teeth stand on an ellipse seen from above; the way along it is measured in small steps
- `faceOf.loop`: the skin inside: from the edge of the lips over the gums to the throat. Its first ring is the edge itself and goes wherever the lips go
- `faceOf`: the tongue
- `painted`: below: fourteen teeth in their gums, above: the skin of the mouth from the lips to the throat, and the tongue
- `picture`: the same for every mouth: painted once, 80 ms

## src/fighter/actor/ground.ts

- Where a body comes near the floor it takes the light away: soft shade from balls along its limbs, dark where a foot stands or a back lies, gone when it leaves the ground. One flat piece on the floor that darkens what is already drawn there.
- `BALLS`: from joint, to joint, how far on the way (over 1: beyond it), radius in metres
- `Ground.constructor.fragmentShader`: a ball of radius r at height h hides r * r * h / distance^3 of the sky from a place on the floor
- `Ground.constructor.main`: squared: the light that comes back from the body is missing too, and a foot stands heavier

## src/fighter/actor/inside.ts

- What the look into the body (shared/xray.ts) has to know about a recorded fighter: the same body, but standing with hanging arms and with the joint names of the game.
- `LIST`: the trunk first, then both sides, every bone after the one it hangs on
- `insideOf`:
  - home: { P, D } place and turn of every joint with hanging arms
  - everything that is not named here is read from the body itself

## src/fighter/actor/looks.ts

- What each recorded fighter is made of. plan: which pieces are left out and which are special, recipe: how the painted pictures become surfaces (paint.ts), look: numbers for shared/materials.ts, glsl: what the drawing programs do on top. Boxes are in 1400 steps over the picture of the body.
- `skinAround`: brightness of the skin around here, without anything that is not skin
- `HAIR`: her painted hair, as an outline: shoes, scarf, back and neck lie close around it in the picture
- `shape`: how far a point is from an outline, in steps: below 0 is inside
- `GUARD`: the guard over nose and mouth of mako, one half: steps from the middle line, height in the picture
- `PLACES`: What lies where in Sable's picture. Where two materials come close, a box takes a corner of its neighbour along: a bit of sleeve turns into leather, the leather around a plate into metal
- `trunk`: her trunk, between the leather of the leg above it and the red side of the top on its left
- `armPlate`: the bare metal of the three guards
- `glove`: her glove beside the shorts, and the belt under the seam of the top
- `sable`: rim: the two edge lights (cool from the windows, hot from the pour), fill: how much of the light of the hall reaches the body, glow: strength of the painted lamps (embers, brighter the fuller the meter), front: the lamp beside the camera, edge: strength of the light around the edges (warm on the side of the pour, cool on the other) and how narrow it is, relief: see bake.ts level: the eyes look out of the middle of their lids (a ball that sits deep), a number: and stay so many radians farther below the upper lid, moods: what this face shows in its own way (see shared/face.ts). Hers keeps its mouth shut: with the common ones she pulled a crooked sneer in every close-up
- `off`: sash tails, their rings, the bow on the back, coins, the painted string bow, ribbons in the hair, the loose end of the scarf
- `leather`: the buckles on her calves and the knot at her forearm

### The painted light goes, one living tone stays, with everything small that was painted

- `rel`: weak differences in the painting are only flat patches of an old bake: they melt into their surroundings, brows, lashes, lips and folds stay

### Cloth

- `wrap`: the wraps of hand, arm and chest: old bandage, dull, grey with sweat and dust, dark in the folds

### Leather

- `c`: black and greased. Any lighter, and the lamps make it look like the steel beside it

### Scratches and rubbed edges are bare and bright, the rest is dull with age

- clouds of old polish and dust, so a lamp never fills a whole plate with white
- around his eyes: black paint, smeared on by hand, a little skin shows where it is thin
- the glass of the lamps
- `shape`:
  - the brows come down toward the nose and stand out over the eyes, the guard gets a little more room. Places are metres from the joint of the head
  - skin around the eyes and the eyes themselves
- `ring`: a lone bright spot in the painting is no blue cloth
- `half_`: the guard over nose and mouth: a hard shell with a rubber hem and slits to breathe through
- `age`: a heavy grey blue cloth, graphite plates that are rubbed bare at the edges, black rubber in the seams

### What the drawing programs do on top: textures for every part, and text for the slots of shared/glsl.ts. The relief picture (bake.ts) also holds creases (b) and how open a place is (a)

- `rise`: which way a height in metres rises on the surface
- `edge`: light around the edges: warm from the molten steel, cool from the lamp behind. Only on edges that look toward the lamp and where the body does not stand in its way, so it never becomes an outline. It gets its strength from the lamps of the stage, so it dims and flickers with them
- `FRONT`: a soft lamp beside the camera, always on the other side than the molten steel. It keeps both of them readable in front of the bright hall, and faces never sink into the dark. uFront: x sideways, y up, z toward the camera, w strength
- `CALM`: beside lamps and machines the light of the hall can come from everywhere at once and wash every shape away: more than usual counts only a little
- `MEND`: how large a metre is in the picture: 1 when two metres fill its height the tone at the seams (seams.ts). A body without these numbers has zeros here: no change
- `MOUTH`: gums, tongue and the skin of the mouth are soft and dull, only the teeth shine
- `LID`: A head without lids that move: a closing lid is drawn on the ball: skin with a fold above and a dark line of lashes at the edge that comes down
- `hurt`:
  - between boot and guard: a dark wrap, no bare ankle
  - folds that come and go with the mood: two between the brows, some across the root of the nose, one from the wing of the nose to the corner of the mouth. a: aside, v: above the eyes, in half distances between them
  - the shine of skin is never even: patches of it, broken by the grain
  - grease and dust: half the shine of a clean skin
  - the inside of a sleeve and of the skirt lies in its own shade
  - very near, one dot of the picture is larger than a dot of the screen: smeared along the strand, the dots become hairs
  - the maker painted wide shade into his colours (spine, arm pits, belly). It is taken out again and counted once, as openness
  - scales like the skin of a shark, pressed into the stretch cloth: deep blue, tight and a little wet, darker toward the inside of the limbs
  - ribs in the dark stretch zones
  - fine twill pressed into the plates
- `hurt.q`: soot and dust of the mill: wiped over arms, shoulders and legs in the direction of the limb, thin on the face. Where it lies the skin is dull, and sweat opens it again
- `hurt.even`: red and alpha together: smooth, without the relief of the painting (war paint, glass)
- `hurt.gLamp`: the lamps in the suit: smooth amber glass, dark while they are off
- `BATTERED`: What blows do to a suit, on top of the wounds of shared/hurt.ts (w.r = how hard this spot was hit): plates chip and crack, cloth is rubbed pale, then torn open
- `suit`: Vesper (Eve) and Flint (Ely) each use a single atlas. Their painted suits have their own packed roughness and metalness, with separate face and eye islands. Keep the bright seams, lining and armor in the original palette.
- Only Vesper's uncovered eye moves. The leather patch stays on her head.

### Wren (Lola B Styperek) and Bram (Brute): one picture each, put together from what their maker painted, everything on it by its place

- `CHAPTER`: Sable, Vesper, Flint, Wren and Bram are one family: the same text for all of them, and what makes them different comes as numbers (`uKin`, `uGrimy` in mixamo.ts). A card needs .2 to .4 s for each text it has not seen, one after the other, so a fighter with a text of their own made a new player wait again at every name they looked at. Only what a number cannot say belongs into the text. Mako (`look.apart`, `uKin.w`) shares skin, eyes and metal with them, two programs of a quarter of a second less on a first visit, and the card time of a picture stays the same. His suit is a text of its own. No part of him is cut by the picture of shares, so none of him wears stone by it either (`MocapBody.shares`)
- `LAMP`: the painted lamps of his suit and its buckles: embers, brighter the fuller the meter
- `look.mane`: Hair and skin meet inside of triangles: those are drawn as both, the hair stands off the skin and ends where the painting says. A dot without a share is hair. sure: how large a share has to be before a material is drawn there at all
- `look.sock`: metres above the floor below which Sable, Vesper and Flint wear cloth, -1: bare skin down to the feet
- `WREN`: her face, from the neck up to the fringe and around the ears
- heavy cotton, washed a hundred times: the orange has lost its fire, the white is the white of old bandages. Dust of the mill in the folds and along the hems
- `ink`:
  - the ink of his tattoos has gone blue and grey with the years
  - blood under the skin comes and goes from hand to hand, sun and years left spots on the shoulders
- `look.soot`: how strong the soot is, and where its edge begins and ends. On Wren and Bram it lies thinner and without an edge: on so much bare skin the marks of Sable's would look like a rash

## src/fighter/actor/names.ts

- Three names for every joint: the one in the recorded file, the one the shared body code knows, and the one of the game.
- `nameBones`: joints of the file -> [{ name, up, p, q, ours }] in the same order

## src/fighter/actor/paint.ts

- Turns the pictures their maker painted into what the light needs, once, on the graphics card: a clean colour without painted light, occlusion / roughness / metal, a mask (skin: thin, sweats, veins; hair: the way of the strands), and the share of every material.
- `box`: inside a box of the picture (1400 steps), with a soft edge of e steps
- `bulge`: how the relief curls outward (edges) or inward (creases) over d pixels
- `flow`: the way of painted strands: across the strongest change of brightness and relief, evened out over about 40 pixels so that neighbours run together
- `paintActor`:
  - src: { map, spec, gloss, normal, glow }, recipe: glsl that fills colour, orm, mask, zone. Gives the pictures and the shares as bytes
  - a large picture takes 20 to 40 ms to reach the card, so they go one by one
- `paintActor.few`: the shares again, small, for sorting the triangles

## src/fighter/actor/parts.ts

- Takes the meshes of a recorded fighter apart: one part per material, without anything that dangles. Which triangle belongs where is read from the picture of shares (see paint.ts).
- `within`: a box [left, top, right, bottom] or an outline [[x, y], [x, y], ...]
- `splitActor`:
  - actor: from loadActor, plan: from looks.ts { off: boxes in the picture that are left out, joints: names whose pieces are left out, eyes, hair: boxes, tress: hair lies where the recipe gives no share to any material, and stands so many metres off the skin } round: how a coarse body is rounded (shared/refine.ts), zone: { data, size } the shares as bytes: skin, cloth, leather, metal. All boxes are in 1400 steps over the picture One part more, 'under': the outer surface in one piece without anything loose (plan.loose), for the look into the body
  - what stays, still in one piece. A coarse body is rounded here, before the materials take it apart: so both sides of every border keep the same shape
- `splitActor.kinds`: pieces of one kind become one part
- `puff`: a shell moves outward. Points in one place stay together
- `plain`: numbers as they are meant, however the file has packed them
- `holes`: The triangles that are left out. A few of them that touch nothing but the body around them would only tear a hole into it: those stay
- `gather`: every corner once, in the order the triangles need it
- `ball`: the middle and the size of the ball that points lie on

## src/fighter/actor/seams.ts

- `ROUNDS`: The seams of the painted picture. Her skin lies in the picture in several pieces, and where two of them meet the painter did not always use the same tone: a straight edge behind the ear. Every point on a seam lies in the picture more than once. All of its places get the same tone, and the change fades out over the points around it.
- `mendSeams`:
  - part: the skin from splitActor, map: { data, size } bytes of the painted colour gives three numbers for each point: what the colour is multiplied with, minus 1 (0 = no change)
  - something else is painted there: a bandage, a strap, dirt
- `mendSeams.tone`: light, not bytes: the middle of a small square around the place
- `mendSeams.near`: points around it, each the faded middle of its neighbours

## src/fighter/actor/steps.ts

- Work on the graphics card that a running game can go on beside: every step leaves the renderer as it found it
- `aside`: what a step changes is put back before anybody else draws
- `line`: gives the page back for a moment. A message comes back as soon as the page has drawn and heard its keys, a timer only 4 ms later, and a fighter takes two hundred such breaths
- `through`: runs the steps of a generator with the page going on in between. What a step gives back as a promise is waited for, and handed to the next one. If it fails, the generator hears of it where it waits
- `through.got`: small steps go together
- `bytes`:
  - the bytes of a picture on the card, without standing still until the card has caught up, which took up to .8 s
  - three leaves it bound while it waits, and nobody else could read a picture
- `shown`: Whoever asks the card something, such as whether a program is there, stands behind every picture that is on its way to it: a tenth of a second on a slow machine, for each question that is not asked in the same moment as another. So while pictures are shown nobody asks again and again: once after a pause, and everything at the same time. Behind the loading picture there is nothing to hold up And what the card is given in one piece, the next picture waits for: so somebody who is made ahead comes in small pieces, one after each picture. Whoever is chosen is waited for, and comes as fast as it goes
- `next`: after the next picture. A page that nobody looks at draws none, there the clock counts
- `PIECE`:
  - a picture goes to the card. A large one is 16 MB, and the page stood still until the card had taken it, behind everything that waited there already: in strips there is always room for one. three.js can send a part as well, but it asks the card for five settings before each, and every question waits like that too
  - dots that go after each picture, 4 MB. Several small ones share a piece
- `sent`:
  - only its place
  - thrown away meanwhile
- `rows`: draws into all of a target, a few rows after each picture. The smaller sizes of its pictures are made once, at the end
- `known`: the programs' own numbers, all in one go. Only the first question waits. On Windows each of them takes about 12 ms as well, so the page gets a moment in between there
- `built`: asks for the programs of these materials and gives the page back until they are there. A picture that needs a program at once waits for it, .2 to .4 s on Windows. sets: [mesh, scene, camera, materials], all of them are built at the same time
- `built.all`: one that is gone, with its graphics card or by itself, is never ready

## src/fighter/actor/strands.ts

- Loose hair. The hair of a recorded fighter is a smooth shell with one clean edge, like a helmet. Here grow locks that break up that edge, and single strands that stand off the shell. Both follow the painted way of the strands and become part of the hair mesh, so they get its colour, its light and its movement. a lock is a flat tapering strip; a strand is a line that the vertex program widens toward the camera (attribute strand: way * (1 + rank), half width with its side as sign). Strands only show in close pictures, those with a low rank first: thinner than a pixel they would flicker
- `growStrands`:
  - part: the hair from splitActor, way: { data, size } bytes of the mask picture (r, g = cos and sin of twice the angle, a = 1/2 marks hair), head: the joint of the head o: { top: no loose edge above this height over the joint, locks: millimetres between two locks, thin: strands along the edges, slim: width of the locks (1), down: short soft hairs along the edges, fly: strands anywhere, ears: [x, y, z, r] a ball around one ear, counted from the joint, for both sides: loose hair stays short there, seed }
  - short soft hairs close to the skin fill the gaps between the points of the locks. They lie flat and all go nearly the same way
  - strips look outward on their front
- `growStrands.grid`: which triangle lies at a place of the picture, and what the body is like there
- `growStrands.along`: the way of the strands: as a step in the picture, and as metres on the body for one whole picture
- `growStrands.trace`: follows the strands over the shell, first: which way to start
- `growStrands.fall`: from the last place on the shell on through the air: it goes on, sinks and turns a little to the side On the picture it goes back over the shell, on a short path in shorter steps: two rows in one place would leave the drawing program without a way of the strands, and it would draw glaring dots
- `growStrands.lock`: a flat strip that starts under the shell, comes out of it and ends in a point
- `growStrands.strand`: a line, both of its edges in the same place. rank 0 shows first, 1 only from very near
- `growStrands.edges`: the free edges of the shell: sides of only one triangle
- `growStrands.over`: a path that comes out over the edge there, or nothing if the strands run along it
- `growStrands.short`: beside the ear only a stub: it covers the clean edge of the shell and never lies across the ear
- `growStrands.size`: strands that stand off anywhere, more of them from the larger triangles
- `growStrands.more`: everything into one mesh. All of it hangs on the head
- `STRAND`: the parts of the drawing program: strands turn toward the camera and show by nearness (vNear from looks.ts)

## src/fighter/actor/swing.ts

- What hangs on a recorded body and was stiff in the file: a skirt, a bunch of dreadlocks. Its points become joints of the body like all others, so the drawing programs know nothing of it. They pull back to where the recorded body would have them (its own weights), are late, swing past and stay outside of legs and neck: shared/sim.ts.
- `Swing`: plan: { name: { chain: joints of the file from the head down } or { part, box: place in the picture (1400 steps), rows: heights in metres from the seam down, cols, tuck: what is worn below it goes in, deeper where nobody sees it }, near: joints it must not go through, and how it behaves (shared/sim.ts) }
- `Swing.ring`:
  - a closed ring of points around the hips
  - the card has these points already: the pictures of the body were baked from them
- `Swing.ring.a`: the cloth around this place: how far it is from the middle, and what the recorded body hangs it on
- `Swing.share`: hands the cloth over to its points. The seam stays with the body
- `Swing.show`: where it hangs now, without time going by
- `Swing.update`: the fighter went to x: what hangs stays behind. dt: slowed seconds (0 in a hit stop)

## src/fighter/body.ts

- A plain pack body on our skeleton. It stands in until a finished fighter lands, with the same calls.
- `createBody`: the mesh is brought to the fighter's size and direction once, then the bones carry it

## src/fighter/cast.ts

- Who steps into the ring. With the recorded fighters in public/local they are used, otherwise the free bodies with our own clips (see docs/MOCAP.md).
- `isRecorded`: whether these come with a recorded body. Known long before the bodies are there
- `files`: Cache only compressed bytes. Painting a body consumes its source textures, and two instances cannot share the skeleton, facial poses or wound targets.
- `fetchFighter`: asks for the files of somebody who may come next, while another one is still being made
- `createFighterOf`: a phone does not hold on to the files of a finished fighter, the browser has them on disk. What is on its way for somebody else stays
- `create.dawn`: Flint's double turns her to stone like everybody else

## src/fighter/create.ts

- One fighter from one GLB: loads it, moves it with the poses of src/anim, draws it, and keeps what the fight does to it. const f = await createFighter({ who, url, skeleton, renderer, quality, look }) The GLB is a body of the pack with its 65 joints, moved by pack.ts. url counts from public/, skeleton comes from src/fighter/<who>/skeleton.ts. look = small changes per material name or kind, e.g. { skin: { pores: 1 }, cloth_top: { fine: 'cloth_knit' }, eyes: { iris: 0x4a6272 } }. The file format is written down in tools/fighters/shared/README.md, the calls in docs/PLAN.md.
- `createFighter.f`: the skeleton inside has to be there before the first super
- `OURS`: The soft shade under feet, hands and a back on the floor asks for the joints of a recorded body: here it gets ours in their place
- `standing`: our bones in their rest pose: arms hanging
- `Fighter.constructor.n`: P: where every joint is, D: how far it is turned away from the resting body
- `Fighter.constructor`: the eyeballs in the resting head: the lids lie on them and bulge over the clear front, wherever it looks
- `Fighter.constructor.wounds`: a plain three.js skeleton as well, so that other passes over the scene still move the body whatever adds to the drawing programs: { u: uniforms, glsl: chapters of glsl.ts, update(dt, real), reset(), dispose() }
- `Fighter.constructor.craft`:
  - the look into the body stays the last one: it takes the finished colour of all the others and turns it into a thin film
  - every body can be turned to stone, only she burns to ash among the free bodies
- `Fighter.peek`: for the test page: show one number of the light instead of the picture
- `Fighter.findEyes`: the file has eye balls but no eye bones: give each its own, in the middle of the ball
- `Fighter.solve`: the joints of the file from our own bones
- `Fighter.follow`: the same for this picture, with everything that hangs on them
- `Fighter.send`:
  - hands every joint's way from rest to now over to the drawing
  - a scene that takes the body apart hides it: no shade without a body
- `Fighter`: some points of the body in the world, for the shadow box
- `Fighter.where`: bone: a name of skeleton.ts (its own axes) or a joint of the file (axes of the resting body)
- `Fighter.watch`: the eyes follow the head of the other fighter in the same picture. watch(point in the world) sends them somewhere else, watch(null) back
- `Fighter.hurt`: a blow at a place in the world, dir = the way it pushes along x
- `Fighter.light`:
  - field: the baked probes of the stage as loadProbes gives them, flashes: up to four short lights { at, colour, power, radius }
  - the effects put lamps of their own into the scene: a flash that already shines there is left out here
- `Fighter.update.s`: sweat builds up with time, work and blows
- `Fighter.warm`: draws every variant once, small and behind the loading picture, so that nothing has to be built in the middle of a fight. Wait for it: the skeleton has to be here first
- `Fighter.xray`: looks into the body around a bone, breaks a bone in there: see shared/xray.ts
- `Fighter.slice`: up to 8 planes in the world, gives back the cuts: see shared/slice.ts
- `Fighter.reset.keep`: the next round of the same match, so wounds and sweat stay

## src/fighter/mako/index.ts

- Mako, the heavyweight. His body, face, clothes and pictures come out of tools/fighters/mako, the shared loader moves and draws him.
- `hair`: Dark brown hair. High quality grows single hairs that take the colour as it is, low quality keeps the painted cards, which come out darker. Wide dull highlights, no wet glitter
- `scalp`: Clipped by a barber: longest on the crown, it stands up there and gets shorter and thinner toward the shaved sides. All of one length it looks like a cap
- `high`: steel eyes, dark enough to stand out from the white under the heavy brow
- `low`: no soft shade around the eyes there: they have to be darker by themselves
- `createMako.aim`: He is a head taller than anybody else. Eyes that follow all the way down pull the lids over them and he looks tired: he looks from under his brow instead. Turned all the way to the side they show nothing but white: past seventeen degrees the head has to do the rest
- `createMako.links`: body.chain(false) takes the chain off his forearm while a scene or a move swings it, body.chain(true) or a reset puts it back
- `PIT`: Head and body are two meshes, and the loader measures how round the skin is in each one alone. Where they meet at the neck both get the mean, or a line shows in the light. In the armpit the skin folds tightly in the bind pose only: taken for thin flesh it would glow like a wound under a raised arm
- `shrink`: Every picture lies unpacked on the graphics card, four bytes a texel. Small things and soft pictures get less room there than in the file: 529 MB in place of 629, and 260 in low quality. The loader draws the eyes by itself and never looks at theirs

## src/fighter/mako/skeleton.ts

- Mako: 1.96 m, 118 kg.
- `skeleton`: Made by tools/anim/pack.py from the pack body: metres at real size, right side. size: real size over pack size. sole: thickness of the sole under the bare foot.

## src/fighter/mixamo.ts

- A fighter from Mixamo: the body, its joints and (in the same file or in a second one) every recorded take. Brings all of it into the space of a fighter (metres, looking along +x, own right toward +z), dresses it with the shared skin, cloth, leather, metal, hair and eyes, and lets it follow the pose of the player. The files are not part of this repository, see docs/MOCAP.md. What a fighter is made of stands in actor/looks.ts.
- `put`: a picture of the file that is painted over: off the card, and its unpacked copy, 16 MB for a large one, out of the memory (shared via `disposeTexture` in `shared/images.ts` with `Fighter.dispose()` and Dawn Mage so `ImageBitmap.close()` runs immediately on dispose). After `splitActor` and `bakeActor`, `MocapBody.rise` also drops `painted.shares`, disposes raw `actor.parts` geometries/materials/unused maps, and clears `actor.parts`
- `MocapBody.async`: actor: from loadActor, player: moves it (places P and turns D of every joint), style: from outfit.ts It takes a second to put a body together. Step by step, so that a game that is running goes on drawing
- `MocapBody.rise`: only Sable burns, but the others with her kind of look share her programs as long as the text is the same to the letter
- `MocapBody.rise.shares`: for the stone, as in actor/looks.ts
- `MocapBody.rise.joints`: a plain three.js skeleton as well, so that other passes over the scene still move the body
- `MocapBody.charge`: how full the meter is, 0..1: the lamps on the suit say so
- `MocapBody.peek`: one number of the light instead of the picture, for the test pages
- `MocapBody`:
  - loose locks and strands on the smooth shell of the hair
  - one tone on both sides of a seam in the picture of the skin
  - some points of the body in the world, for the shadow box
- `MocapBody.reshape`: small changes of the head: shape gets a point (counted from the joint of the head), its normal and its place in the picture, and gives the new place
- `MocapBody.hanging`: the resting body holds its arms out; muscles are written for hanging arms: places and turns of that stance
- `MocapBody.hanging.names`: the same body in the words of the game, for the muscles: turn of every bone away from hanging
- `MocapBody.findEyes`: every eye ball turns around its own middle
- `MocapBody.findLids`: where the lids (or the slits of a mask) end around every eye
- `MocapBody.follow`: the pose of the player, with everything that hangs on it
- `MocapBody.send`: hands every joint's way from rest to now over to the drawing
- `MocapBody.out`: from the space of the body to the world. In a fight it looks to one side or the other, in the hall it turns any way (src/view/roam.ts)
- `MocapBody.put.x`: place in the ring
- `MocapBody.watch`: the opponent, so that the eyes can follow: a point in the world
- `MocapBody.aim.turn`: the whites never take over: a soft limit, and far to the side the eyes give up and look ahead
- `MocapBody.hurt`: a blow at a place in the world, dir = the way it pushes along x
- `MocapBody.light`:
  - field: the baked probes of the stage, flashes: up to four short lights { at, colour, power, radius }
  - the effects put lamps of their own into the scene: a flash that already shines there is left out here
- `MocapBody.update.s`: sweat builds up with time, work and blows
- `MocapBody.hide`: the named parts of the body and all that hangs on them
- `MocapBody.xray`: a look at the bones: amount 0..1, bone: a name, a place in the world, or nothing for the whole body. crack breaks a bone in there, burn sets the body on fire: see shared/xray.ts and burn.ts
- `MocapBody.ripen`: what the body can do without while it only stands there: takes, clips, and what the fire needs to know. In small steps
- `MocapBody.reset.keep`: the next round of the same match, so wounds and sweat stay

## src/fighter/outfit.ts

- The surfaces of the recorded fighters: gives their bodies the shared drawing kit and the plan of what they are made of (actor/looks.ts).

## src/fighter/pack.ts

- Hands a solved pose over to the joints of a pack body (Quaternius Universal Base Characters, 65 joints). Every bone of ours has one joint. In the rest pose they sit in the same place; only their own axes differ, and that difference never changes.
- `jointName`: the joint of a bone: chest -> spine_03, handR -> hand_r
- `FACE`: a pack body looks along +z, a fighter along +x
- `fitPack`: skeleton: from src/fighter/<who>/skeleton.ts joints: [{ name, parent (index or -1), p, q }], place and turn of every joint of the GLB in its rest pose, in the GLB's own space Gives: place(p) and turn(q) bring anything from the GLB's space into the fighter's (metres, looking along +x, soles on the floor); rest: the joints there; pose(rig, P, Q): place and turn of every joint for a solved pose. Joints that are not ours (finger tips, sim_*) ride on the nearest one above
- `fitPack.lie`: how our bone lies when the pack body stands with its arms out

## src/fighter/roster.ts

- `ROSTER`: A roster ID selects the body, the takes and the numbers. Sounds, scenes and finishers key off the style.
- `needsStage`: the mage of the dawn is lit by the sky of the place. All others can be made before it stands
- `bulk`: how much room somebody takes on the card of a computer, in fighters with pictures 2048 wide: those weigh 106 MB, the mage of the dawn 200. It goes with the square of `size` in the look: Grok's pictures were 4096 wide for a day and he weighed 425. A test holds the two together, so whoever gets larger pictures gets his weight here as well. A phone keeps 1024 for all of them
- `pairLoader`: Keep the live pair intact until both fighters are ready. A body may move to the other side, but a mirror match needs two independent rigs and materials. ready(bodies, wanted, free): what newcomers need before they can be shown. Meanwhile the live pair goes on; wanted() turns false when somebody else was chosen, free() is waited for between two steps of somebody who is made ahead. settle: ms before a choice that replaces an unfinished one starts to load, so that running past four names does not load four fighters. keep: how many finished bodies may wait unseen. A body takes one to three seconds to make, so nobody who has been here is thrown away while there is room, and soon(ids) makes the ones who may be chosen next, one after the other, whenever nobody waits for a choice and nobody fights (hold). most: how many bodies may exist at the same time hurry(on): somebody waits for a choice. ahead: false for phones, soon(ids) only asks for the files of the next one then lost: whether the graphics card is away right now (forget)
- `pairLoader.current`: { ids, jobs: [{ id, actor, failed, used, fit }], answer }. used: settles when nobody makes this body ready any more, fit: it can be shown
- `pairLoader.spare`: jobs that nobody asks for now, the one that is made ahead, who else may be wanted soon
- `pairLoader.card`: A browser may take the graphics card away and give it back empty, an iPhone does it when memory runs short. What was painted on it is gone then, and a body is made of such pictures: it turns black or is not drawn at all. card: how often that has happened. Whoever was made for an earlier one is made again aside: a choice that was loaded and not used yet when its card went
- `pairLoader.trim`: a second body of the same fighter goes before anybody else, then the heaviest, then the oldest
- `pairLoader.takes`, `filled`: the reserve is filled by weight, the light ones first. On a computer that says it has 8 GB (`waiting` in view/world.ts) there are seven units, room for everybody as they are now. Somebody of weight 4 would not fit and would be made when one looks at him, 1.1 s instead of at once: with Grok at that size the public page held 2.4 GB on the card after a quarter of a minute and the browser 5.4, on a Mac with 8. Alone, as the next rival, he would be made ahead there all the same. With less memory there are two units
- `pairLoader.pick`: looked at before and picked now: it is on its way already
- `pairLoader.made`: a choice that has been given up may still load for a long time, nobody waits for it
- `pairLoader.bring`: it is made once more after a lost card, and not there yet
- `pairLoader.attempt`:
  - gives nothing when the card went away in the middle of it
  - a body that is given up meanwhile is thrown away afterwards, not under the hands of ready()
  - nobody can be made without a card. It goes on when there is one again, or when somebody else is chosen
- `pairLoader.attempt.seats`: who stands there stays, who was on the way for the choice before comes along, and so does everybody who waits unseen
- `pairLoader.forget`: The card is back and empty. shown(apply): puts the new ones in place of the old ones
- `pairLoader.renew`: Those who stand there are made again, unless somebody else was chosen meanwhile. Then they go anyway, or they are asked for once more when that choice is over. The choice that waited to be used comes after them
- `pairLoader.work.j`: the files of the next one come meanwhile
- `pairLoader.work`: whoever is really wanted is asked for once more, and then the player is told
- `pairLoader.hold`: on: somebody fights. Making a body takes the card from the picture, on a slow machine .2 to .5 s at a time, so nobody is made ahead until the fight is over. Whoever is chosen comes at once all the same free(job): waits as long as somebody fights and nobody has asked for this one
- `pairLoader.thin`: room: how many may go on waiting until the next soon(). Without a number: the ring is closed

## src/fighter/sable/index.ts

- Sable, the fast kicker. Her body, face, clothes and pictures come out of tools/fighters/sable, the shared loader moves and draws her.
- `HAIR`: near black. strands: with 1 a strand of the shared picture would be a millimetre wide on her, and her hair would shine in broad strokes of paint
- `TONE`: a little warmer than the common tone, which makes light skin pink. One value for head, body and nails, or a seam would show at the neck
- `hair`: the strands of the braid cross, so its shine is broader. Brown eyes
- `hair_shaved`: cut with clippers: single dark hairs, no soft undercoat, the stubble in her skin picture gives the tone
- `hair_brow`: a little lighter than the hair on her head
- `hair_lash`: fine lashes without paint
- `skin_head`: her own pictures carry pores already: much more of the shared relief on top turns skin into hammered metal under a lamp from the side
- `cloth_top`: smooth sports cloth has little fluff: with more of it black turns grey under the lamps
- `leather_gloves`: a nail is smooth
- `leather_soles`: rubber: fine scratches instead of the grain of leather
- `sim`: a heavy rope of hair: it hangs and swings, it does not keep the shape it was built in
- `ROOM`: Every picture lies unpacked on the graphics card, four bytes a dot and a third more for its smaller copies: 839 MB as large as they are in the file. Small parts and soft pictures get less room there, that leaves 727, and 176 in low quality. Longest side of colour, relief and roughness. Low quality, for phones, gets half of that, and only skin more than 1024. The mask is never touched: the drawing code measures the raised veins in dots of its size. The loader draws the eyes by itself and never looks at their pictures
- `round`:
  - The game rounds skin, clothes and leather when it loads them. Long hair needs it too, or the lobes of the braid have corners at their outline
  - drawn, in the shadow pictures and in the look into the body
- `round.old`: the new points need numbers of real muscles, not the middle of two numbers
- `LONG`: Which way the strands of long hair run at every point: where the picture runs upward. The game works it out once per triangle, and where it jumps from one triangle to the next the shine jumps. ways() gives every point its own, and the lines in COMBED read it smoothly in between. In low quality too, there the triangles are largest
- `ways.id`: points that lie on each other have one number, and one way
- `strands`:
  - The lines that are drawn on the braid have to bend smoothly as well. New points get picture coordinates halfway between their two ends, on a straight line, and then smaller triangles change nothing: the lines keep their kinks. So every point keeps the slope of its coordinates (g) while the triangles are split. Between two ends a curve with those slopes lies (g0 - g1) . (p1 - p0) / 8 beside the middle, and that is half of: mean g . mean p - mean (g . p)
  - times the size of the triangle: large ones count more
- `FAR`: From afar the game draws brows and lashes up to 2.8 times as wide, so that they do not drown in light skin. Hers are dark, and turned into scribbles and eyeliner: only so much of it stays
- `finer.soft`: own.whole sets nothing but the widening. own also makes every hair wider because fewer are drawn from afar: that part stays
- `finer.whole`: every hair, for a cut body
- `STEPS`: Fine hairs that have come loose from the braid. The game's own program for single hairs draws them: ribbons that face the camera, never thinner than a pixel, and what is too much fades. From the distance of a fight nothing is left of them, so nothing shimmers
- `loose.braid`: no braid in the file, no loose hairs
- `loose.x`: somewhere on the braid, large triangles more often
- `loose.out`: out of the braid, along its strands, and across them
- `loose.wild`: half of them short and broken off, half lie close, a few are long and stand off. Each bends its own way and a little downward
- `loose`:
  - Always every hair and never wider, as for a cut body: from afar they fade. And no mark in the depth: the film keeps one depth for each pixel, a line this fine gets it only here and there, and the blur of the lens would turn the hair into dashes
  - both lists in the same order: cuts, fire and the look into the body go through them
- `ROPE`: Her braid is as thick as a wrist, but whatever swings in the game folds like a thread: it stood up from the back of her head like a snake, bent by up to 180 degrees at one joint, where its lobes came apart, and its end flew at 32 metres per second. So after every step of the game the braid is set right. The first link turns away from the way it was built by no more than root, every other one away from the link above it by no more than bend (radians). hair.py leaves out the faces that nobody sees within these two turns: whoever makes them wider has to build the hair again. Hair rubs on hair (rub, 1/s), and nothing gets faster than top (m/s)
- `heavy.keep`: the point at i hangs on the one at a. It is turned back until it is no further than most away from the way
- `heavy`:
  - both ends give way
  - the speed that is left: each point is carried along by the one above it
- `TURNED`: Real skin mirrors only a part of what a smooth film of oil would. Seen from the side a film mirrors most of all, and with three warm lamps behind her the side of her nose and her temple looked like gold leaf. So where skin turns away from the camera its shine gets weaker and wider. What is smoother than dry skin keeps all of it: blood, water And the shadow that she throws on herself is asked a little above her skin, or the skin would shade itself. How high depends on how far around the shadow code looks: 5 mm in a fight, 9 when the two stand six metres apart, and nearly three times as far up and down in the light of the molten steel, which is taller than wide. The shared height does not know that and is 2 to 5 mm too low where a lamp comes in at a slant. Every row of triangles got a dark line there, and the side of her neck looked like a washboard
- `soft`: around: how far the shadow code looks to the side and up, seen from the lamp (soft: SOFT in lamps.ts, its softest edge, one dot, and the stream of steel is taller than wide). The filter of the card adds three quarters of a dot
- `MIRRORED`: From a few steps away a lamp and a window mirrored in an eye are smaller than a dot of the picture. The shared window is brighter around itself than in its middle then, and the lamps come and go with every small turn: the eye glitters. Here both are never smaller than a dot, and as much dimmer as they are wider. From close up they stay as they were
- `own`:
  - Her skin and eyes get programs of their own, or the other fighter would get this too. The lines go last, after wounds and burns: they look at these numbers. They are in the list only while a program is written
  - a body that is cut in two is drawn with other programs, made at the first cut. Its pieces get the same lines, the cut faces do not
- `createSable`:
  - Teeth get darker toward the throat. The loader takes the size of the part for the place where that begins, but the size counts the wide open mouth too, and her front teeth passed for back teeth. So it is told, in metres in front of the middle of her head. The second number is the height of a line of glass along the edge of the teeth. That is in her picture already: 0 puts it out of sight
  - The hairs of a brow are finer than a pixel and therefore nearly clear, but each one hid all the hairs under it that were drawn later: from a few steps away the brow broke up into grains. Without a mark in the depth they add up
  - low quality grows fewer hairs, there a quarter of it is too pale
- `createSable.aim`: Eyes turned all the way to the side show nothing but white: past seventeen degrees the head has to do the rest. She looks at a taller man from under her brows

## src/fighter/sable/skeleton.ts

- Sable: 1.74 m, 64 kg.
- `skeleton`: Made by tools/anim/pack.py from the pack body: metres at real size, right side. size: real size over pack size. sole: thickness of the sole under the bare foot.

## src/fighter/shared/burn.ts

- Fire that eats across a body: a thin hot edge runs away from the place where it starts. Behind it skin blisters and turns to cracked char with embers in the seams, cloth and hair burn away in holes, leather chars, steel glows dull, eyes go blind. All patterns lie on the resting body, so nothing swims when the fighter moves. body.burn(.4, { from: 'handR' }) from: a point in the world, a bone, or nothing (up from the feet, hands and head follow). It counts when the fire starts body.fire.points(6) places on the burning edge right now, for flames, smoke and light
- metres the edge has come, heat that is left, time, height of the shoulders; places where cloth chars but stays
- metres behind the edge, before it gets ragged
- metres from this piece of cloth to skin that lies under it. Only the burning drawing reads it, so `own` lays an empty list down and `ripen` fills it later: on a slow phone .065 s less before a fighter appears. Cut pieces share the same list and get the numbers as well. `show` finishes what is left before anything burns
- `LINKS`: the fire runs along the bones, so it never jumps through the air from a leg to an arm: [joint, joint above it]
- `COUNT`: plus the crown of the head and the place where it starts; how far the edge runs on after the last point, so that everything gets time to char
- `AHEAD`: thin things catch fire earlier, metres before the skin
- `i`: fireChance for all eight corners in one go
- `fireGone`: above 0 in a hole, in metres
- `fireGlow`: the colour of heat: dark red, orange, yellow, nearly white
- `fireGrain`: flesh splits along the limb: arms lie along z, everything else stands along y
- `fireHub`: plates between cracks: metres to the next crack, which way that grows, and three numbers for every plate. fireHub = way from the middle of the plate and metres, fireSeam = a number for the crack itself
- `fireRise`: which way a height rises on the skin
- `fireEdge`: the burning edge itself: a ragged line of a millimetre or two, sharp toward what is still whole, fading into the char. Only pieces of it are white hot. x = metres behind it
- `crust`: skin and leather: scorched and blistered before the edge, then a crust of plates with embers between them
- `crust.bub`: before the edge: red and dry, blisters, then brown and black
- `crust.open`: the crust: plates of their own black, each at its own angle. Some cracks gape, many are only a hair
- `crust.flake`: flakes that lift right behind the edge
- `crust.draught`: embers in the cracks: hottest behind the edge, then they cool, breathe and gather in a few places
- `cloth`: brown, then black toward the holes, with a crumbling edge; where it stays it is a black rag with ash on the threads
- `worm`: where it cannot burn through, thin lines of embers creep through the threads
- `metal`: steel only takes the heat: scale on it, a dull glow that stays
- `vertex`: char is thinner than flesh: the surface sinks by a few millimetres, less where the limb itself is thin
- `box`: the number of a little box, from its three places
- `Burn.own`: a body made for the picture has no skin under its clothes: cloth that hides nothing may turn black, but it must not burn away
- `Burn.inner`: every point of the skin that is not at an open edge, sorted into little boxes
- `Burn.home`: a point in the world, on the resting body: [place, the two nodes it lies between]
- `Burn.start`: how far the fire has to run to every node, from where it starts
- `Burn.start.spots`: the first and the last piece of the body to burn, from a few hundred points
- `Burn.set.amount`: the first few hundredths rush through the warm air before the body, so nothing pops at the start
- `Burn.points`: up to n places on the burning edge right now, as far apart as they can be
- `Burn.show`:
  - the burning programs are a second set, so a body that does not burn pays nothing
  - building: the shaders are not there yet (view/world.ts)
- `Burn.warm`: draws with the burning programs for a picture, so that the first flame never stutters. The body looks the same meanwhile
- `Burn.update`: embers cool down once the fire has stopped running, but never quite
- `Burn.reset`: always whole again, also between two rounds of a match: nobody fights on as char

## src/fighter/shared/craft.ts

- What a skill does to a body: it burns up into ash and comes back out of it, it turns to stone, a double of stone falls to pieces. The ash is one more chapter in the programs of the one who burns. Grey is a chapter in the programs of everybody, it costs nothing to build. The stone itself is a small program of its own (ROCK), the same for skin, cloth, metal, eyes and hair and for every fighter: nothing of sweat, wounds or x-ray shows through stone. In the programs of the fighters it made each of them half as slow again to build on Windows, for everybody and before the first fight. world.ts has it built when somebody who leaves a double of stone stands in the ring. Until it is there a body stays plain grey, so nobody waits for it. A statue is the same body once more with a pose of its own (view/skills.ts). uAsh: how much of the body is gone (0 to 1), how hot the edge is uStone: how much of it is stone, which stone. 0 to .5: grey grows over it, still in its own programs. .5 to 1: cracks and grain come out of the grey uBreak: seconds since it broke, the way the blow pushes along x, how hard
- what was dark on the body stays a little darker, so that a face stays a face
- how open a place is (bake.ts), and the inside of a sleeve
- a piece that turns over shows its own faces to the lamps, the inner side as well, or it would be as dark as the hollow it came from
- the inner side of a shell was never meant to be seen: it gets at least the soft light of the hall
- `craftPlates`: plates between cracks: metres to the next crack, and three numbers for the plate
- `craftStone`: grey stone of the hall: large clouds of two tones, dark and pale grains, sand, pits. It is cracked into plates that sit a little askew, some cracks gape, most are a hair
- `col`: rust that ran down over it
- `CUT`: a body burns away in ragged holes, hands, feet and head first
- `PLAIN`: grey, what was dark stays darker. It grows over a body with a ragged edge of pale dust
- `END`: lightD: only the soft lamp beside the camera by now (looks.ts)
- `LIT`: what the lamps throw on it so far: with the looks of a fighter only the soft lamp beside the camera (looks.ts), which END adds once more
- `SHARDS`: It breaks into pieces as large as a fist: each falls by itself, turns over, stays on the floor for a moment and crumbles there. For the picture and for the shadows
- `cut`: a triangle between two pieces: only there its number is not the same everywhere
- `ROCK`: The stone itself (rock in glsl.ts)
- `end`: The soft lamp beside the camera alone (looks.ts), stronger than on a fighter: in the light of the hall it would be as pale as plaster, and all the lamps with their shadows would have to be built
- `SHARE`: what it asks for and not every surface has. uShare: the surfaces of most recorded fighters are one and the same skin of triangles, and each draws its own share of it. uOpen: how much the baked openness counts (both: actor/looks.ts)
- `isRock`: A surface wears the stone or its own program. Everything that three.js writes into the text of a program is the same for all of them then, so all of them share one. Only lids and brows that lie on the eyeballs of a body made in code keep making room for them (BALLS), which is a second one
- `Hard`: of(): every surface of the body that can wear it, and what draws it then. wear(): puts it on or takes it off, whatever the body does. ready: it is built (view/world.ts), before that nobody is sent to the driver for it. on: there is grey or stone to see
- `Hard.stone`: how much of the body is stone
- `Craft.constructor.burns`: this one can burn to ash. Single hairs are no stone, they stay grey, and so do the teeth
- `Craft.ash`: how much of the body is gone
- `ORDINARY`: The same stone on a body with ordinary three.js materials, which has no chapters of its own (Dawn Mage). Before its first picture. Each of its surfaces gets a twin of stone on the same bones: where grey has grown over the body its own surface ends and the twin begins, so that nothing can jump. As a second set of its own nine programs the stone took Windows 10 s longer, and then the first picture with it stood still for 1.4 to 2.5 s
- `REST`: metres in the pose it was made in, whatever units the file has
- `TWIN`: it never breaks, so nobody sees an inner side but as dark dots along an outline and between sheets of hair
- `Coat.grey`:
  - grey in its own program, for as long as there is no stone
  - glass has no twin and stays grey
- `Coat.twin`: its shadow stays the one of the body, and so does the blur of its movement

## src/fighter/shared/cuts.ts

- `MOST`: A body that comes apart, as chapters for the drawing programs (glsl.ts). They sleep in every program of a recorded fighter until uCutOn wakes them: the pieces (src/cinema/recorded_pieces.ts) are drawn by the very programs of the whole body, so the driver has nothing left to build when somebody is cut. The casting of steel uses the same text. A cut is closed: seen through the back of the far wall, the eye enters the piece at the plane of the cut, and that is the place that gets drawn, with muscle, bone and marrow where the bones really are. how many cuts a piece can have, and the distance of a plane that cuts nothing
- `TOP`:
  - uCutOn: 0 the whole body, 1 cut, 2 cut and closed. uCutAt: the planes in the world, a piece lies where they are positive
  - where the line of sight enters the piece through a cut: how far along it (1 is here), number of the cut (-1: through none)
- `TOP.boneOf`: distance to the middle of the nearest bone (x) and how thick that is (y)
- `CUT`: a torn edge instead of a ruled one. Both sides of a cut read the same pattern, so they still fit together
- `face_`: liquid: runs down in streaks, cooler toward the rims. Then a dark skin grows on it, cracks, and what is below shines through the cracks until that is cold as well
- what runs out of the cut soaks into the cloth beside it
- `FACE`:
  - ray: how far apart two pixels look, for every metre of distance
  - still soft in the middle, set at the rim
  - bundles of muscle in pale sheaths, round the bone a white ring with marrow inside
- `FACE.k`: from afar the fine grain fades instead of glittering

## src/fighter/shared/depth.ts

- Shadows ask the browser to compare a distance with a depth picture. Some browsers cannot: Safari in Apple's iPhone simulator answers "in the shade" for every place, and both fighters stood in the dark. Asked once for each renderer, with a picture whose left half is near and whose right half is far. Where the answer is wrong, the shaders compare by themselves (BLIND)

## src/fighter/shared/face.ts

- The face acts: named moods blend fast and natural, eyes blink and follow the opponent, and the face answers blows and effort by itself.
- `ballOf`:
  - The true shape of an eyeball. at: points of its surface, mid and r: middle and radius of the box around it. The ball sits a little behind the middle of the box and its clear front stands out: { back: how far behind, r: radius of the ball, out: how far the front stands out, wide: how far down the side it reaches (radians) }
  - on a ball the square of the distance is a straight line along the axis of the eye
- `Face.constructor.own`: moods that this face shows in its own way
- `Face.stay`: the mood that lies under all others while nobody asks for one
- `Face.flinch`: the eyes snap shut before the head knows what hit it, and open slowly again
- `Face.react`: a mood of its own for a moment: pain after a blow, a shout with one, effort while striking. A mood that was asked for hides only the effort
- `Face.update`:
  - aim: [turn, lift] of the eyes toward the opponent, in the head's own space, radians
  - the mouth breathes, brows never stand quite still
  - blinks come unevenly: some are only half, some come twice, tired ones are slow; a long look aside takes one along
  - the eyes jump, they never slide: small jumps around the target, now and then a longer one, and tiny ones all the time
- `Face.update.open`: eyes torn open: the lids go above their resting place
- `Face.update.lift`: lids go with the look: down with it, and a little open when it goes up. A blow and rage open the pupil, light and effort close it, it is never quite still
- `Face.fit`: the room between the resting lids (lidsOf: how far below and above the middle of the ball they leave it open). With it the look turns around the middle of the opening and stops before the pupil hides behind a lid: a head that hangs down does not show two white eyes
- `Face.gaze`: the turn of an eye in the head

## src/fighter/shared/flesh.ts

- What the flesh of a body knows about itself: how round the surface is, how soft, which muscles lie below, and how hard every muscle works in a pose.
- `PAIRED`: name, bone, place (x, part of the bone's length, z), size (x, part, z), how far it swells in metres
- `LATE`: flesh that comes a little late: part of a joint (rest space, share of the way to the next joint), how much of it swings
- `Flesh.constructor`: home: places and turns of the joints when the body stands with hanging arms, the rest pose of skeleton.ts. All muscle places are written for that stance
- `Flesh.mark`: two extra attributes: flesh = [roundness 1/m, softness, how much head, 0], muscle = [number, share, number, share]
- `Flesh.marking`: light creeps into a narrow hollow as well as around an edge
- `Flesh.marking.muscles`: forty thousand corners and two dozen muscles: everything that is the same for all corners is looked up before, and nothing is made anew for each. A muscle further away than 1.2 of its size in one direction counts nothing
- `Flesh.tense`: how hard each muscle works: bent joints, fists, and limbs that are being thrown

### What blows and quick moves do to it

- `Flesh.wave`: a wave runs away from a blow: place and way on the resting body, power 0..1.2. Three at a time
- `Flesh.follow`: P, D: places and turns of the joints now. Writes how far the flesh of every joint is behind into the third row of the pose

## src/fighter/shared/glsl.ts

- The drawing programs of a fighter. One way to move a vertex (used by the picture, by shadows and by the damage painter) and one way to light a pixel, with a chapter per material.

### Moving a vertex: muscles swell, bones turn (dual quaternions keep the volume of twisted limbs), soft flesh lags behind, blows send waves

- row 0: turn, row 1: move + hidden, row 2: lag of the flesh, row 3: dust (hurt.ts)
- place + strength; age, speed, length, reach; way of the blow
- roundness, work of the muscles, how much head, hidden
- a cut is measured on the body without its waves
- way of the hair + which side of it; half width, hair or undercoat, chance, length
- the eyeballs in the resting head; where their clear front looks and how wide it is (squared); how far it stands out
- a hair is a ribbon that faces the camera, never thinner than a pixel: what is too much then fades
- `v`: measured on the resting body, so that it runs along the skin and never jumps over to an arm
- `lidded`: lids, lashes and the wet rim lie on the ball and make room for its clear front, however the eyes look and the face moves
- `o`: the inner side of a lid stays where it is

### The fighters' own shadow pictures (lamps.ts), for the fighters and for the floor. i: 0 the key light, 1 the molten steel, 2 the light from behind

- a browser that cannot compare with a depth picture (depth.ts)
- `away`: metres from the lamp's camera
- `slack`: m metres in the steps of its depth

### The light: every lamp of the stage, crisp own shadows for the key light and the steel, the baked light field, up to four flashes

- the light field of the hall: six sides at every point, cold and hot light one behind the other in depth. A fine volume over the fight, a wide one around it
- strength of cold and hot. on, share of the plain sky light, share of the mirrored room, gain
- where the lamp from behind and the molten steel shine from, w: how much of them gets here past the body, and their colours
- four neighbouring pixels look for what stands in the way together, each in directions of its own. Nothing here is random, so there is no grain
- hall: what the big shadow pictures of the stage let through, for the first lamps of a kind
- where the hall keeps the lamp away, and on a side that looks away from it, nothing arrives with or without a shadow. The four neighbours decide together, because they share what they see
- drop: how sharp the shine of the water on top is
- `wanted`: no: none of these four pixels can show the shadow of this lamp, so nothing is looked up
- `ownShadow`: x: sharp, y: wide (for red light that creeps under the skin), z: metres of flesh between the lamp and here
- `all_`: in a wide soft edge the four also share what they saw. A hard edge keeps every pixel of its own
- `arrives`: what arrives here on a surface that looks along n
- `around`: soft: how far each colour creeps round the edge
- `EACH_LAMP`: Every lamp goes through one loop, so that the own shadow and the answer of the material stand in the program once. With a copy for each lamp the driver needed half as long again to build it. Nothing in the loop may read a picture with a level it finds by itself: neighbouring pixels can see different lamps
- `int`: the lamps of the stage by kind, then four flashes, then two soft lamps from behind
- `uBurning`: 0 when no flash burns, neither one of ours nor a lamp of the effects. Then the loop leaves all eight of them out: .9 ms of a computer's picture. Asked for each lamp on its own it costs more than it saves (+.35 ms)
- `burning`: worked out when the card asks for it, from the lamps as they are then, so that no flash is missing in its first picture, in whatever order the world is updated. Without lamps of the effects it says 1
- `far`: who: which of the own shadows belongs to it
- `dbg`: what comes back: through the material, and off its surface
- `grad`: on the skin: which way the three axes of the resting body run, and which way the picture runs
- `restX`: how the resting body runs from pixel to pixel, taken once outside of every branch
- `lay`: a fine tile laid on the resting body from three sides; gives its slope on the skin and its height
- `safe`: a highlight may be bright, but it never burns to a white patch one broken number would become a black box in the glow: it ends here (max gives its first value back when the second is no number)
- `calm`: no sparkle from detail smaller than a pixel

### How each material answers one lamp

- `n`: red light travels furthest under the skin: it sees a softer surface and a softer shadow
- `flesh`: light that comes out of ears, nostrils and fingers from behind
- the finest hairs catch light at the edge
- from here on shine() gives nothing
- where all three ways end, see lightD and front
- chance of this hair, 1 = a single hair, less = many that lie close; melt: hairs are thinner than a pixel, so their glints melt into one soft band and nothing sparkles
- `sl`: three ways of light: off the surface of a hair (white, shifted to the root), once around inside it (coloured, shifted to the tip), and straight through from behind

### The pixel

- eyes get used to the warm light of a fire, a lens does not: skin in it would look like orange peel
- `sky`: the room in the shine is as bright as the light that comes from there
- `bind`: Chapters that other files add to every program, as text: top (declarations), cut (first, may discard), hurt (changes the surface S before the light), end (changes the finished colour c), vtop and vertex the same for moving a vertex (transformed, objectNormal). kind is skin, eyes, teeth, hair, cloth, leather or metal.

### Skin

- `skin`:
  - pores, veins, redness, freckles; a small shift of the colour
  - where the eyes lie in the resting face, and how far around them the eye light reaches
  - veins stand out when the muscle works
  - sun spots, tiny veins and small moles, only where the camera can see them
  - beads and runs on top of a thin film
  - the small soft lamp beside the camera that every film close-up has, so that eyes never drown in their sockets
- `skin.dots`: round spots of many sizes, one at most in every little box
- `skin.diffuseColor`: the clip plane of the floor mirror writes its soft edge into it
- `skin.cav`: pores and fine lines
- `skin.spot`: blood close under the skin, uneven colour, never one flat tone
- `skin.ao`: the picture darkens creases once more by itself

### Cloth, leather, metal, teeth

- `solid`:
  - layer, size of a tile in metres, depth, how much it colours
  - pale scuffs of a picture that is stretched over the fingers would look like fur: grey is held down, dyed parts keep their colour
  - ivory, a little see-through at the biting edge and where they turn away, darker toward the back of the mouth, wet but no mirror
  - spit is a soft shine, no mirror
  - lips and gums throw light on them
  - the picture's own dark creases would swallow them behind narrow lips; in the full light of a lamp they get nothing on top
- `solid.diffuseColor`: the clip plane of the floor mirror writes its soft edge into it

### Stone, the same for every surface (craft.ts). No lamps of the hall and no shadows in it, so it is built quickly

- `rock.diffuseColor`: the clip plane of the floor mirror writes its soft edge into it

### Single hairs over an undercoat (GROWN, made by hair.ts), or cards and shells with a picture

- `hair`:
  - strands across the picture, how rough, share of grey hairs, how wild the shades; brightness of a grey picture, how much a single hair shines
  - the undercoat: hairs too many and too short to draw one by one
- `hair.diffuseColor`: the clip plane of the floor mirror writes its soft edge into it
- `hair.f`: short strokes along the way the hair lies, in small fields of a few millimetres; they melt into one tone when they get smaller than a pixel

### A clear bulge over a deep iris, a veined warm grey ball, wet all over, and lids that shade it and hold a line of tears

- `eyes`:
  - lid edges (angles) from the inner to the outer corner; radius in mm, inner corner, outer corner, blood
  - the ball lets red light creep a little; through the bulge a lamp from one side lights the far side of the iris
  - the wet rim of the lids
  - the eye light, as on the skin around it
  - calm on the iris: seen from the side the mirrored hall would cover it, and the eye turns white
  - the bright places of the room in front of the face. They stand still in the room, so they slide over the eye when head or camera move, and they are only as bright as the light that reaches the eye
- `eyes.pale`: the colour of an iris must stay readable in tinted light
- `eyes.back`: the lens inside mirrors the lamp again, dim, and it moves against the first image
- `eyes.softBox`: a soft box of light in the room, seen in the wet of the eye: r = mirrored look, d = where it stands, half its width and height
- `eyes.diffuseColor`: the clip plane of the floor mirror writes its soft edge into it
- `eyes.turnAt`: where this point is between the lids, in millimetres
- `eyes.cn`: the clear bulge bends the look into the eye: the iris lies deeper than the surface
- `eyes.go`: iris: rays from the pupil to the rim, a frayed ring around the pupil, a few dark pits, a dark soft rim
- `eyes.warp`: the ball: warm grey, pink toward the corners and the lids, fine veins that run to the iris
- `eyes.shade_`: the upper lid and its lashes shade the ball, a dark line where it touches; the lower lid shades little and holds a line of tears
- `titled`: Under which name three.js keeps a program: a number made of its text. Fighters whose skin or cloth is written the same share one, where each had its own before and built it again
- `naming`: start: what the material is, text(): both halves of the program, body: only when its key changes are they written anew

## src/fighter/shared/hair.ts

- Grows real hair. A hair mesh without a see-through picture is only a solid shell, so it is used as a stencil: where it covers the skin, thousands of single hairs grow out of the skin itself, over a thin dark undercoat. Scalp, beard and brows come from their shells, lashes grow along the lid edge that is found around each eye ball. Hair cards with a see-through picture stay as they are. Everything moves with the skin below: same joints, same soft flesh, same face shapes. growHair(parts, eyes, look, low) look.<material or style>: { length, density, width, lift, fade, grow: false }, styles are scalp, beard, brow, lash
- `STYLE`: hairs per square centimetre, length and half width in metres, how far they stand off, how much the undercoat hides, step of the undercoat, softness of the outline

### A set of triangles that answers: what does this ray meet? Kept in a grid of small boxes

- `Net.meet`: calls back with (way, triangle, place in it) for everything the ray meets, in no order
- `lookAt`: is the picture grey, is it see-through? Looked at once, very small
- `skinOf`: the skin around the hair as one net, with a way back to the marks of every point
- `skinOf.all`: along the seams of the pictures a point exists twice: one name and one direction for both
- `pieces`: the separate pieces of a shell
- `CARDS`: Short hair made of loose cards tells where hair grows as well: all cards of one side count as one piece, and what is see-through in their picture is bare skin
- `length`: times the length of the cards
- `holes`: how solid the picture of the cards is at a place, 0 to 1

### Where the lids end: from the middle of the ball outward, up and down until the skin is in the way. Angles for 24 places from the inner to the outer corner

- `lidsOf.open`: beyond the corners the lids are closed: both edges run together

### Collects points of hair: undercoat first, then hairs in a mixed order, so that far away only some of them need to be drawn

- `Coat.build.names`: face shapes that move this part of the skin
- `Coat.build.marks`:
  - marks of the skin at one point of a triangle: joints, flesh, muscles
  - most of a head hangs on one joint only: nothing to mix
- `isShell`: a stencil is one to a few closed pieces that lie on the head. Single strands of the file and a braid that swings are hair already
- `growHair.solid`: how high the shell stands over a point of the skin, or nothing
- `grow.crown`: which way the hair lies: out of a whorl on the crown, down the cheeks, sideways from under the nose, along the brow
- `grow.soft`: a tall brow gets thinner toward its edges
- `grow.look_`:
  - inside of the lips: no hair
  - and no brow on a lid
- `grow.plan`: a first look at the corners and the middle of each triangle: inside the hair big steps are enough, along its outline they are fine
- `grow.edge`: neighbours meet in the same points along their edge, otherwise the skin glitters through tiny gaps
- `hair`:
  - one hair: it leaves the skin steep, then lies down along the flow, with a little will of its own
  - the skin of a file is coarse and flat between its points: a hair that lies low must not sink into it
- `lashes`: lashes stand on the edge of the lids, fan out to the corners and curl: long and dark above, short and sparse below
- `wetRim`: The gap between the lids and the ball gets a wet pink rim, a thin strip that hangs on the lid: below it holds the line of tears. It joins the mesh of the eyes, its uv.x is -1 (lower) or -2 (upper), uv.y runs from the lid to the ball
- `wetRim.names`: it opens and closes with the lids

## src/fighter/shared/hurt.ts

- What a fight leaves on a body. Every blow paints redness, bruises, grazes, cuts and blood into a picture of the body at the place it hit; drops of blood and sweat then run down over the real surface, whatever the pose is. Red = bruise, green = how deep the skin is open, blue = blood, alpha = how wet.
- `LIES`: a joint this close to the floor (metres) lies on it

### The stamps: the body itself is drawn flat into its own picture, and every texel knows where on the resting body it lies

- bruise: uneven, darker in the middle, small burst vessels at the rim
- cut: a thin torn line that opens in the middle
- graze: many fine scratches side by side, tiny beads of blood
- spatter: drops thrown away from the blow, long ones further out
- a wet patch of blood
- the print of a chain: link after link

### What every program of the body adds

- `hurt.run`: sweat that runs: a clear line that stands up a little
- `hurt`: dust of the floor on what lay below: soft clouds of powder, fine grit, and scuffs where cloth was dragged
- `Hurt.constructor.body`: everything a blow can meet, and those of them that can be painted

### A picture for each part that can be hurt

- `Hurt.own.side`: left and right share one place in the picture: nothing can be painted there
- `Hurt.draw`: draw one thing into a picture without disturbing anything else
- `Hurt`: kind: 0 bruise, 1 cut, 2 graze, 3 spatter, 4 wet patch, 5 print of a chain. at, n, t: place, outside and direction on the resting body. amp: bruise, open skin, blood, wet

### Where a point of the resting body is right now (fighter's own space)

- `Hurt.meet`: the spot on the body that a blow at `at` (world) coming along `dir` meets first
- `Hurt.meet.b`: a fist in front of the chest is not what was hit
- `Hurt.spot`: the nearest place on a part to a point of the resting body, as a place to bleed from

### A blow

- `Hurt.blow.drag`: which way the skin is dragged: mostly along the blow, a little up or down
- `Hurt.nose`: blood from the nose: the tip is the part of the head that stands out furthest

### Drops

- `Hurt.run`:
  - one drop goes `way` metres down over the triangles
  - flat ground: it stands still and soaks in
  - a crease: go along it
- `Hurt.run.to`: the hem of a cloth, the rim of a mesh
- `Hurt.run.bary`: the neighbour runs along the same edge the other way
- `Hurt.line`: the stroke a drop leaves between two places inside one triangle
- `Hurt.dust`: whatever lies on the floor picks up its dust: a way (on the resting body) and an amount for every joint, in the last row of the pose
- `Hurt.update`: sweat gathers on the brow, the chest and the back, and runs
- `Hurt.own`: initializes `tHurt` to `kit.black` without allocating `target` or `cover` until the first actual write in `stamp()` (`k > 0`) or `update()` (`s.at > 0`); `update()` skips `dry` while `!s.used || !s.target`
- `Hurt.warm`: one triangle, one stroke and one drying pass into a temporary `4x4` target disposed immediately so shaders compile ahead without allocating full wound targets before combat
- `metres`: how many metres one full picture width covers, on average
- `shared`: do two parts of the body lie on the same place of the picture? Counts how often a coarse grid is covered
- `surface`: triangles with their neighbours, for everything that walks over the body
- `surface.frame`: a triangle laid flat: metres along its first edge and across it, and how those metres lie in the picture

## src/fighter/shared/joints.ts

- Helper joints that a real body has and the pack skeleton does not: the twist of a limb is spread along it instead of wringing the shoulder, hip or wrist.
- `turnTo`: the shortest turn from one direction to another
- `apart`: a turn r taken apart: first a twist by `a` around the axis, then the bend `s`
- `Joints.share`: hand the weights of a limb over to its helpers, by the place along the limb
- `Joints.solve`:
  - places and turns of the helpers for this pose
  - the forearm: the elbow end keeps still, the wrist end goes all the way with the hand

## src/fighter/shared/kit.ts

- What all fighters of one renderer share: fine detail tiles, the table of light under the skin, blank pictures, and a small studio light in case the stage brings none.
- `patternOf`: a phone keeps 512 dots of each pattern, so it also fetches no more: 2.5 MB less, half a second at 40 Mbit and close to two at 12. The small ones lie in `public/fighters/shared/phone`, made from the large ones with cwebp -q 92 -alpha_q 100 -exact -m 6 -sharp_yuv -resize 512 512. In a fight the picture is .003 of 255 steps away from the one before
- `tiles`: fetches all layer blobs in parallel, decodes them sequentially with `createImageBitmap` + `close()` to avoid concurrent decode spikes, and zeroes its scratch 2D canvas in `finally`
- `TILE`: metres per tile
- `scatterTable`: How much light arrives on round flesh, for every angle of the light (across) and every roundness (up). Six blurs of red, green and blue as measured on real skin.
- `studioLight`: a dark hall with a hot gate behind and cold windows above. The returned PMREM render target is retained on the kit and disposed on studio reset or `releaseKit(renderer)` during world teardown.

## src/fighter/shared/lamps.ts

- Looks at the lamps of the stage and picks three: the key light, the strongest spot (the molten steel) and the light from behind (userData.back). From each it draws a crisp shadow picture of all fighters, fitted tightly around them, side by side in one target. Fighters and the floor read it: sharp where things touch, softer with every metre between them.
- `noField`: the light field before a stage hands over its own (src/stage/light.ts)
- `SOFT`: how wide the edge of a shadow gets per metre between the thing and its shadow: the key is a window of .4 m eight metres away, the stream of steel is narrow and tall, the light from the roof is nearly a point
- `Lamps.constructor.u`: uOwn: from the world into the shadow picture. uOwnK: size of a dot, metres of depth, softness per metre, on. uOwnP: near and far end (0 for parallel light), how tall the lamp is
- `Lamps.ready`: every body reports when it has a new pose. The shadow is drawn once, right before the next picture of the scene: three.js calls onBeforeRender before it starts on its own work
- `Lamps.look.order`: three.js puts lamps with shadows first, and so must the numbers here
- `Lamps.fit`: points the lamp's camera at everybody and closes the frame around them
- `Lamps.fit.near`: as the lamp sees them: everything is measured one metre in front of it

## src/fighter/shared/lighten.ts

- Suits with more than HEAVY triangles are brought down to ENOUGH on phones, where a fighter is about 400 dots high. Every part is drawn for the shadow, the mirror and the picture, so Mako's suit alone was 76,000 triangles and 12 % of a picture. Skin stays as it is: it bends and its face moves.

## src/fighter/shared/load.ts

- Reads a fighter GLB on the pack skeleton and brings every mesh into one shape: resting body at the size of the fighter and in our axes (looking along +x, own right hand toward +z), all joints in one list. Extra joints named sim_<piece>_<row>_<col> swing. Forgiving: rigid meshes, other joint orders and missing pictures are fine.
- `loadBody`: skeleton: from src/fighter/<who>/skeleton.ts, it knows how big the fighter is
- `loadBody.fit`: from the numbers of the file to the fighter; every joint knows the bone of ours that moves it
- `loadBody.to`: the way from the numbers in the file to the resting body
- `loadBody.M`: face shapes
- `numbering`: gives three whole numbers the same number whenever they come again, counted from 0. A plain table and no text as a key: on a slow phone the texts for the corners and edges of a body took a fifth of the time it needs. most: no more than so many different ones will come
- `weld`: vertices at the same place (split by a seam) get one number

## src/fighter/shared/materials.ts

- Dresses every mesh: picks the program for its material name and hands over pictures and numbers.
- `PLAIN`: what a material looks like when its maker says nothing: colour, [occlusion, roughness, metal], fine tile, its depth, how much it colours, soft edge light
- `socketsOf`: where the eyes lie in the resting face and how far around them the eye light reaches, for bodies with two, one or no eyes. eyes: [{ mid, r }]
- `solid`: three.js writes into the text of a program whether something shines through and how its colour is multiplied. A body says there what its thin film in the x-ray says (xray.ts), so both are one program, and the driver builds these large shaders once. mixed: a card also makes its own code for each way of mixing colours, .12 to .24 s for each part of a body, and the film mixes. So on a phone the body is drawn mixing as well, with a cover of 1, and its film needs nothing new: on the names of a first visit that was 1.5 s of work for the card, now .4 (phone version, this Mac). It costs a phone picture nothing (9.42 ms both). A computer draws without mixing: there it took up to four milliseconds of every picture, and it prepares the film while the game loads. The picture is the same but for single dots of the finest noise, as many brighter as darker, a hundredth of what changes from one picture to the next. Hair never mixes: a beard of cards has soft edges, and they would show what is behind them
- `mixes`: a double of stone and the cut pieces of a body wear its programs, so they have to mix as it does. Otherwise all of them were built again, .78 s in one picture when Flint came
- `dress.hair`: a grey picture only gives light and dark, the colour is ours. rough = how wide the highlights are, grey = share of grey hairs, shades = how much single hairs differ
- `dress.brow`: brows and lashes are darker and duller than the hair above; pictures of cards show single hairs in full light, a head of hair is much darker
- `dress`:
  - three.js calls this hook of the material for every mesh right before it is drawn, after the one of the mesh
  - how bright grey may get in the picture of this part
  - s: what three.js has written down for the program it builds. s.defines are those of the surface that asks, which can also be the one of a double (view/skills.ts)
- `size`: grown hair: tells the program how big a pixel is, and far away draws fewer but wider hairs. The change is slow and spread over all of them, nothing pops
- `thin.draw`: brows are thin: from afar the bright skin between the hairs would wash them out
- `thin.whole`: every hair, for the pieces of a cut body, which choose their own hairs
- `metresOf`: how many metres one full picture width covers, on average

## src/fighter/shared/quiet.ts

- `quiet`: The pass that measures how far everything moved (view/motion.ts) draws every mesh once more with a skin of its own. A mesh that bends in its own way would stand there in its resting pose, so it is left out. So it is in the black and white picture of a blow (cinema/index.ts), where the soft shade on the floor would be a black slab. The pieces of a cut body belong into that picture: ink = false keeps them there.

## src/fighter/shared/refine.ts

- Rounds a coarse body when it is loaded: an edge across which the surface turns a lot gets a point in its middle that lies on the curve between both ends (as in PN triangles), so wet highlights and outlines run round and not along the edges of triangles. Only the welded places of its two ends decide what happens to an edge, so both sides of a seam split in the same way and no gap can open.
- `ROUND`: how round each kind of surface gets
- `CELL`: answers whether a place lies close to clothes: there the skin keeps the shape of the file, so that rounding never brings it out through them
- `refine`: turn: how many degrees the surface may turn along one edge, least: edges shorter than this stay (metres), most: the mesh stops growing at this many times its size, still(x, y, z): new points stay on the straight edge here, only(x, y, z): nothing changes elsewhere
- `split.W`: one place and one way out for all points that lie together
- `split.cuts`: does this edge get a point, and where
- `split.dot`: the direction bends along the edge as well, not only halfway between its ends
- `split.si`: the four strongest joints of both ends

## src/fighter/shared/sim.ts

- Everything that swings: cloth panels, braids, chains. The bones named sim_<piece>_<row>_<column> become points that hang on each other, fall, and stay outside the body. Small steps with real speeds, so it runs the same in slow motion, stands still in a hit stop and never blows up.
- `FEEL`: how a piece behaves: weight in the air, how much it keeps its shape, how it stays apart from the body
- `Sim.constructor`:
  - closed around the body
  - how far the cloth may be pulled out of shape, as the recorded body does it
- `Sim.constructor.mid`: the partner on the other side of the body, for the moment the fighter turns round
- `Sim.constructor.near`: how close each point may come to each part of the body: never further away than it was built
- `Sim.stiff`: the place of a point if it were stiff
- `Sim.stiff.on`: it hangs on several parts at once
- `Sim.turn`: the fighter turned round: the cloth stays where it is in the world, its left and right points change places. A piece that hangs on one side only, and every chain, moves along with the bone it hangs on. way: -1 for a body that is drawn as a mirror image from now on (its numbers change sides), 1 for one that really turned
- `Sim.update`:
  - P, Q: places and turns of the bones now. dt: slowed seconds (0 in a hit stop), real: true seconds
  - a jump further than a body can move in one picture (a new round, a cut) starts afresh
  - no time passes in a hit stop: everything keeps its place and its speed, and goes along when the body trembles
- `Sim.step`:
  - from the fixed end down, point by point: outside of the body and never longer than the thread it hangs on
  - a ring of cloth swings outward freely, but hardly inward past its own place: there the body is
  - a skirt with slits is no net: how far each point may get away from its place, more toward the hem
- `Sim.collide`: a little friction
- `Sim.write`: back to bones: each points at the next one down, a cloth also along its row
- `bodyShapes`: round shapes around the bones, measured on the skin itself

## src/fighter/shared/slice.ts

- Cuts a fighter along planes: thin lines that bleed while the body is still whole, then real pieces with wet cut faces that fall, tumble and stay where they land. const cuts = body.slice([{ at: [0, 1.1, 0], normal: [.2, 1, 0] }], { line: 1 }) up to 8 planes in the world, at the pose of this moment cuts.line(1, 2) how strongly the line of plane 2 shows, 0 to 1 (without a number: all planes) cuts.open(.6) lets go: gravity takes every piece, and each drifts away from its planes with this speed cuts.pieces { centre, place, turn, speed, spin, size, floor, free, at() }: free = false hands a piece over to the scene, at() is its middle in the world cuts.land = (at, speed, piece) => {} called when a piece hits the floor cuts.heal() whole again, the same as body.slice([]) and body.reset() A piece is the same mesh once more, with its own sides of the planes and its own rigid move. Each cut face is a flat polygon: a picture of the cross-section, filled from the outline at the moment of the cut, says where there is flesh and how deep it lies under the skin. Flesh that does not hang together becomes pieces of its own. Whole arms, legs and the head on a piece are limp and swing. warm(true) draws the cut kind once, so that nothing waits at the first cut. Numbers of a piece are in the space of the body: x runs to where the fighter looked, y up, the floor at 0.
- `WAYS`: 48 directions all around: the furthest point of a piece in each of them is what touches the floor
- `LIMB`: parts of the body that hang on each other

### Drawing: a vertex also knows how far it was from every plane when the cut was made

- bindMatrix is free here: which side of each plane this piece lies on, and its limbs
- the line of the cut: a dark slit, blood that wells up beside it, soaks in and runs down
- the trunk: layers of muscle and ribs in the wall, lungs or dark round shapes behind it
- a vertebra: a wide round body, behind it the arch around the pale cord, and three wings
- the head: skull, and the dark inside
- fat and skin around it all
- `INSIDE`: what lies inside: bones as lines between the joints, everything else by the depth under the skin
- `who`: the limb this place belongs to: its line, the nearest place on it; the nearest bone
- `cells`: round bundles: how far to the next one, how far from its middle, two numbers of its own
- `col`: muscle: bundles of fibres in thin pale skins, the bundles again in groups
- `bone`: a hard pale ring, spongy red inside
- `pool`: blood stands on it in a thin film, gathers in pools and dulls the pale parts

### The picture of the cross-sections: the outlines as fans of triangles, turning left counts +1 and turning right -1. What is left over is flesh

- `rows`: how deep a point lies inside (below 0: how far outside), in dots of the picture: first along the rows, then along the columns

### Everything that is made once, at the first cut or by warm()

- `Slice.build.v`: shared by everything that is drawn cut. uPose, uSwell, uWork: the living body until it opens, then as it was at that moment
- `Slice.build.weld`: corners that lie on each other count as one
- `Slice.build.most`: the cut faces: a few flat polygons, room for all of them at once
- `Slice.build.scene`: the counting
- `Slice.programs`: every program of a cut body, for whoever switches a kind of drawing on and off (burn.ts)
- `Slice.holder`: a group that stays where the body was when it opened, wherever the fighter goes on to
- `Slice.paint`:
  - the same programs as the whole body with chapters more, for the picture and for both shadows
  - single hairs look the same before and after a cut
- `Slice.copy`: the k-th copy of a mesh, made when it is needed for the first time
- `Slice.copy.make`: made in the middle of a scene: the pass that measures how things moved does not know their old bones and smeared them, and the hall with them
- `Slice.anatomy`: the bones that a cut can meet, on the resting body: from, to, thickness, thickness of the flesh, limb, joint that carries them
- `Slice.anatomy.lo`: the skull fits the head from the brows up

### Cutting

- `Slice.hold`: keeps the pose of this moment
- `Slice.follow`: the pose went on between the line and the opening: every plane goes along with the joint that carries most of the flesh around it
- `Slice.find`: which pieces there are: every triangle belongs to one side of every plane, or is divided. All on the processor, some milliseconds, once
- `Slice.find.axes`: axes in every plane, and how far the flesh reaches along them
- `Slice.find.off`: hidden, torn away before
- `Slice.find.list`: limbs that hold together become one piece
- `Slice.find.over`: slivers grow back onto their neighbour across one plane, as long as nothing else lies there
- `Slice.outlines`: the outline of the flesh in every plane. The cuts through the triangles make chains that turn left around the flesh. A chain that ends in the open (skin is left out under clothes) goes on where the nearest other one begins, so a cut face is always closed
- `Slice.outlines.add`: the inner side of a cloth and small hollows are no holes
- `Slice.outlines.meet`: where the plane meets an edge: always counted from the same corner, so both triangles beside it find the same point
- `Slice.islands`: flesh on the same side of every plane that does not hang together, the top of a shoulder beside a neck for example: pieces of their own
- `Slice.islands.gone`: a strip of one triangle without a corner of its own goes to the island beside it, or falls away
- `Slice.clip`: the part of a flat shape on the given sides of the planes
- `Slice.piece`:
  - weight, middle and the points and balls it touches others with
  - limp limbs have a life of their own: the piece turns around the middle of what is left without them
- `Slice.piece.away`: balls it touches other pieces with: along its bones, and a layer of small ones right behind every cut face
- `Slice.piece.reach`: a long piece does not rest standing on its end: the way it is long in, or nothing
- `Slice.ropes`: arms, legs and the head that hang on a piece unharmed are limp: chains of one or two links that swing, elbows and knees bend one way only
- `Slice.sort`: the triangles in the order of the pieces, so that each draws only its own
- `Slice.section`: the pictures of the cross-sections, side by side
- `Slice.faces`: the flat polygons of the cut faces
- `Slice.skeleton`: the bones at the pose of the cut

### Falling: small equal steps, so that 30, 60 and 120 pictures a second and slow motion all give the same fall

- `Slice.char`: a fire that runs over the body chars the cut faces as well
- `Slice.lay`: puts the meshes where their pieces are
- `Slice.step`:
  - piece against piece
  - piece against floor
- `Slice.swing`: knees that give way still carry a little
- `Slice.limit`: hips and neck do not turn all the way round
- `Slice.bend`: an elbow or a knee: up is the way of the upper link now, d the way of the lower one
- `Slice.limp`: hands the swing of the limbs over to the drawing
- `Slice.warm`: draws the cut kind once behind the loading picture, so that the first cut does not wait for its programs
- `Slice.reset`: also between two rounds of a match: nobody starts the next one in two halves
- `toward`: the shortest turn from one way to another

## src/fighter/shared/slight.ts

- Gives every part of a fighter on a phone its shorter lists (src/view/lesser.ts), one part at a time with a breath between them. `USES`: by the name of the part

## src/fighter/shared/xray.ts

The fighter loads the skeleton through `Xray.preload`. The world no longer starts a separate request on the way into a match.

- A look into the body: xray(amount, bone) turns skin and clothes around a bone into a thin warm film, with wet muscle and the real skeleton behind it. crack(bone, amount) breaks a bone in there. The skeleton is public/fighters/shared/bones.glb, fitted to each fighter: limbs by the length of our own bones, skull, ribs and pelvis by measuring how much room the skin leaves. How it is drawn: the normal programs leave the region out, then come the far inside wall, the bones, the muscles, and the normal programs once more as a film. Nothing of it is drawn while the amount is 0.

### The skeleton file: where its bones rest and how long they are (metres)

- `inBites`: goes through a long job a few ms at a time
- `read`: all bones in one list of points, sorted by bone. Shoulder blades and collar bones become bones of their own
- `read.same`: which triangles hang together

### Fitting the skeleton into one body. Gives every point its place in our standing pose and the bones that carry it

- `hides`: the surface that hides the bones. A body whose surface is sorted by material brings it in one piece
- `fit.room`: how much room there is: back, front and half width of the skin at every height
- `fit.chest`: [height in the file, back, front, half width there, flesh left behind, in front, at the side]
- `fit.H`: the skull: eyes, top and chin where the head has them
- `fit.way`: one function per bone: a point of the file in the bone's own space -> our standing pose
- `fit.u`: the normal goes with the stretching: two directions along the surface tell the new one
- `CELL`: Where a bone still comes out of the skin it moves in, together with everything close to it, so that it keeps its shape. Done once in our standing pose. Points are sorted into cells of 35 mm that lie one behind the other in plain tables: with a list for every cell and a call for every pair this was the longest wait of the whole start
- `cells`: at: x, y, z of every point, use: 0 leaves one out. order: the points cell by cell, find: where a cell starts and ends
- `tuck.kin`: which skin belongs to an arm or a leg: a rib must not look at the arm that hangs beside it
- `tuck.h`: the bags of mouth and nose do not count as skin
- `tuck.group`: hanging arms stand close to the hips and fingers close to each other: none of them moves the other
- `tuck.b`: the nearest skin. Its own cell first: what is found there leaves out most of the others

### The programs

- `REGION`: above 0 = inside the region. uXa: one end and the radius, uXb: the other end and 1 for the whole body, uXk: on, amount, heat, how open; uXl: the light of the blow and its strength
- `INSIDE`: light inside the body: a soft lamp beside the camera, a warm one behind, and the blow itself
- `bump`: small height -> bent normal, without tangents
- `fine`: pores at the ends, long fine lines on the shaft, both fade before they get smaller than a pixel
- `rim`: thin places let the warm light through, far bones sink into the flesh
- `some`: broken edges glow for a moment, uneven, then stay as a dull ember
- `FLESH`: muscles under the skin, and the far inside wall of the body. Both follow the moving flesh
- `q`: vFibre is the resting place pressed together along the muscle: noise in it gives long bundles, dark lines between them, fine threads and pale sinew
- `FILM`: what the normal programs get: out of the region nothing changes, inside they draw nothing the first time and a film the second time
- `LAYERS`: hair, straight on, at its edge, how much the opening glows on it, and where no skull is behind it: many fine layers all but vanish, one closed shell becomes dark glass over the skull and stays hair around it
- `cut`: a look into the head takes all of the hair along, or a bun would hang in the air alone
- `end.leak`: the blow shines a little way through the flesh around the opening
- `AROUND`: which part of the body one bone stands for: from, to, radius
- `HITS`: where a flat bone gives way when nobody says where: a place in the file's own space, how big the pieces are, how far they lie apart
- `Xray.preload`: loads the skeleton and fits it, so that the first look costs no waiting. bite: how many ms of it in a row, the pictures go on in between a file that did not come is asked for again after a while, not with every picture rest: waited for between two bites
- `Xray.build.put`: piece: no part of the body itself, whoever copies the body leaves it out
- `Xray.build.of`: one whole surface under the clothes belongs to the skin
- `Xray.build`:
  - the same program again: once only for the depth of the nearest layer (it adds nothing to the colour, and turning the colours off would be one more thing to build), once as a film
  - cards have holes: only a closed shell can say how near it is
- `Xray.set`: building: its shaders are not there yet (view/world.ts), a look inside would stop the game for seconds amount 0 to 1. bone: a name of ours, a point in the world [x, y, z], a target that was found before (this.target), or nothing for the whole body
- `Xray.tie`: a point in the world stays with the bone it is closest to
- `Xray.follow`:
  - places and turns of our bones for this picture, and the region that hangs on them
  - a point that was named before the first pose
  - at the head all the hair opens, and it is back before the skin has closed
- `Xray.joinOf`: the joint of the skeleton that carries a bone: the jaw hangs on the head

### Breaking a bone. amount: how far the pieces come apart. at: a point in the world where it was hit, otherwise a likely place

- `Xray.crack`:
  - a long bone snaps across, with a wedge on the side of the blow
  - a flat bone breaks into plates around the blow, everything else stays one piece
- `Xray.crack.mesh`: the mesh stays for the next break of this bone: its buffers belong to the whole skeleton and must not be thrown away with it. `Xray.dispose()` detaches shared singleton `BoneFile.index`/`BoneFile.tint` and borrowed attributes on `pool` wrapper geometries before calling `.dispose()`

### Long thin slivers that shoot out of the break and slow down in the flesh

- `Xray.warm`: draws every program of the x-ray in the next picture, so that nothing stops when it is needed. Wait for preload() first
- `Xray.reset.keep`: the next round of the same match, broken bones stay broken
- `away`: how far point i is from a place
- `fibres`: where every point of the skin lies around the bone, pressed together along it (noise in this space makes long strands that draw together where the limb gets thin), and how deep the muscles lie: less in thin places. Nothing in it may jump from joint to joint, or the strands get squeezed into knots there

## src/fighter/skeleton.ts

- `FINGERS`: The bones every fighter has: one for every joint of the pack body (Quaternius). Written for the right side; the left side is its mirror. Bone space: +x is the front, +y up, +z the character's own right. Limbs hang along -y in the rest pose. Metres.
- `human`: size: real size over pack size. ankle: height of the ankle when standing in shoes. sole: thickness of the sole under the bare foot

## src/fighter/actor/grok-look.ts

- `GROK_LOOK`: Grok is a machine. His whole body is one `metal` part, so he has no skin, eyes or hair and takes no wounds. His atlas is 2048 wide on computers (`size`), phones keep 1024. The top sixteenth of the atlas is reserved: the head orb, the chest core and the ring around the head. `grokChapter` in `grok-shade.ts` lights his channels from `uOwn2`, which `src/view/seer.ts` fills. The glow map holds seams in the lower half of red, steady light in the upper half, learned marks in green and their order in blue. The alpha of the base colour carries the clear coat.
- `gFace`: in a fight the camera sees his head from the side and often from behind, so the slit and the ring around the head turn to face the viewer. The ring is stored shrunk to stay under the height of the mesh, because the loader scales the body by it, and is left out of the far shadow map.
- `gArmAt`: shoulder, elbow, wrist and knuckles of both arms with their bones. Where an arm comes within 5 cm of the ring, that piece of the ring sinks into the orb instead of cutting through the arm.

## src/fighter/actor/grok-rigid.ts

- `steady`: Grok's plates are rigid. Muscles do not swell them and the twist helpers do not bend them. A plate may ride one helper whole: its vertices name the helper in the unused fourth skin slot (`PICKS`). His x-ray shows steel and brass, and cuts on him take no blood. The shaders of the x-ray are swapped as soon as it is built, so that they are ready before the first blow. For the same reason blows on him throw sparks only (`hullOf` in `src/fx/blows.ts`).

## src/fighter/actor/grok-bones.ts

- `machineOf`: Grok's inside, built from rams, drums, struts and cables. Each part takes the name of a bone and goes through the same fit, so it sits in the right place and breaks like a bone. `firm` skips the tucking into the skin, which would dent the parts. Green in the tint marks what glows.

## src/fighter/actor/grok-ring.ts

- `unfold`: gives the ring its full size once the body is loaded, so that echoes and castings show it too. `under` keeps the shrunk ring, because FURNACE measures the outline of the neck on it.
