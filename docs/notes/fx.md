# Notes on fx

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/fx/coals.ts

- The burning coals that Wren strikes out of the floor with her heel: they fly off it, roll into a strip, catch, and burn low until somebody has trodden on them, a body lies on them or their time is over. Nothing here needs a program of its own: the lumps are the slag of the castings (forge.ts), what glows between them is the bed under the torn floor (deck.ts).
- `MANY`: MANY: lumps of one strip, DEEP: half as deep as it is, FLY: seconds from the heel to their place
- `createCoals`: beds: two places in the bed of the floor (deck.ts). toss: throws a lump of slag that flies and rolls by itself
- `createCoals.rows`: t: seconds since they left the heel. end: seconds since it was over, below 0 before it. fast: how quickly they go out then
- `createCoals.strike`: her heel on the steel, once per picture while it scrapes: at is where
- `createCoals.hold`: as long as they burn they go with the steps of the rules: nobody is burned by coals that look cold, and none look hot that are not
- `createCoals.scorch`: somebody has a foot on them, or lies on them
- `createCoals.quench`: why: 'time' they are cold, 'used' a foot has scattered them, 'body' somebody lies on them, 'floor' there is no floor any more, 'old' there are new ones, 'end' a scene or the end of the round
- `createCoals.update`:
  - once per picture. t: slowed seconds
  - small tongues, never where nothing lies: they grow from the lumps
- `createCoals.forget`: the strip that was only laid to be drawn once, a kilometre away. Real ones stay

## src/fx/craft.ts

- What the skills throw into the air: a body that goes up in ash and embers and gathers out of them again, a bow of fire and its arrows, stone that rises, cracks and falls to pieces. Everything uses the layers of the blows (index.ts). Only the bow and the arrows are strokes of their own.
- `ARROW`: an arrow that meets something bursts like a ball of fire of this radius
- `PARTS`: the parts of a body that burn, and how much of it each of them is
- `CLOUD`: ash that hangs in the light of the hall
- `createCraft.bows`: state of the bow of each side: how far it is out, how far it is drawn, when somebody last asked for it. at: grip, nock, both tips
- `createCraft.ashes`: Somebody burns up (come 0) or gathers out of the ashes (come 1). where(bone) as in follow(). For as long as it lasts, once per picture. t: seconds since the last one, k: how much of the body is still there
- `createCraft.vanish`:
  - the moment she is gone: what was a body hangs there as a cloud of ash in her shape, and falls apart
  - the shape itself: thick, close to where the limb was and almost at rest, so that for a moment it still is somebody. It thins out from the edges
- `createCraft.appear`: and the moment she stands somewhere else: the air is pushed away, the ash that came along drifts off

### A bow of fire. a: the hand in front, b: the hand on the string, k: how far it is drawn (0 to 1). Once per picture until it is let go

- `createCraft.born`: the rules let it go. Gives back where the arrow leaves the bow
- `createCraft.gone`: it has met something, or its end. Whoever asks throws the flames

### Stone. A figure of it stands up out of somebody who leaves: the dust of it runs down and to both sides

- `createCraft.crumble`:
  - a statue breaks. p: how hard, dir: where to (0 it only falls in)
  - the core of it: lumps as thick as a fist and a head, from the trunk and the thighs. The pieces of the surface that fly with them are shells, and between lumps they read as what broke off them
- `createCraft.chip`: a chip off a statue that holds
- `createCraft.crust`: somebody turns to stone from the place where they touched it, or comes out of it again. p: how hard they are knocked out of it, 0: it only falls off them
- `createCraft.update`:
  - once per picture, before the layers go to the card. The strokes are begun and sent off by index.ts
  - two limbs out of the hand, bent back by the string

## src/fx/deck.ts

- The floor that Bram tears toward himself: a row of tread plates in front of him. Their seams light up while he winds up, then they fold together like a paper, and whoever stands on the last ones comes along. The fold ends in front of their feet and never reaches their legs. Where the plates lay is a bed of slag that still glows. Then the fold sinks away, the slag goes cold, and the floor is whole again: that of the stage, which stays as it is under all of it.
- `PLATES`: PLATES: of one side, START: how far in front of his middle the first one begins
- `HOLD`: seconds after the pull until the fold sinks, that this takes, and until the last heat is gone. STACK: how long it still is when it is shut, in metres
- `BED_V`: the bed under the plates, torn at its rims: crust with fire between the lumps
- `plate`: one plate: a slab whose short sides are torn. It lies along x, its middle is its place
- `Deck.constructor`: stone: the stage has no steel floor, so slabs of its own stone come up
- `Deck.constructor.meshes`: two under his plates, two under the coals (coals.ts)
- `Deck.stone`: another arena has another floor. Both kinds of plates are built once and kept
- `createDeck`: The part that knows the fight: who has his hands in the floor, and who stands on it
- `createDeck.rows`: warm: how far the light has run along the seams, t: seconds since the pull, below 0 before it. far: how far the last plates come along, folds: how many fold up in front of them
- `createDeck.come`: how far they have come at a time: at once, and wearing off, step by step like the one who stands on them (match.ts)
- `createDeck.piece`: the ones that fold are as long as it takes for the shut fold to end where it should, whatever the distance
- `createDeck.warm`: the wind-up, once per picture: k from 0 to 1
- `createDeck.pull`: he pulls. Nobody on it: the near half folds up all the same
- `createDeck.pull.end`: both long sides grind along the floor, all the way
- `createDeck.tow`: somebody comes along: they stood `d` metres away and end up `by` metres nearer
- `createDeck.hold`: as long as he has his hands in it, it goes with the steps of the rules, like the one who stands on it: so both hold still when the blow does
- `createDeck.update`:
  - once per picture. t: slowed seconds
  - stopped before he could pull: the light goes out again
  - the fold goes down with a knock
- `createDeck.update.edge`: what lay under the last ones lies open

## src/fx/fire.ts

- A ball of fire: gathered between two hands, thrown, and torn apart at its end. The gas itself is one card for each ball in the first places of flash.ts. What it leaves behind (tongues, soot, embers) and what becomes of it on a body, a guard, another ball or a barrier comes from the layers that every blow uses. Everything is measured in the radius the rules give the ball, and runs on the clock of the fight. Nothing here makes an object while a ball flies.
- `SIZE`: the radius that all numbers of metres and candela below were found with
- `EDGE`: beyond that a ball has met the barrier
- `DEPTH`: how far in front of the plane of the fight it flies
- `createFire.fires`: state: 0 none, 1 gathered between the hands of `side`, 2 flies as shot `id`, 3 goes out. rest: how far the speed pulls it out in the end, grow: radii per second, shines: it has lamps and hot air of its own. idle: pictures since somebody asked for it last (seconds would let it die on a slow machine). off: how far it still is from the way of its shot
- `createFire.tongue`: one list of wishes for all of them: they are written into the pool at once
- `createFire.die`: it goes out within `secs` and drifts on with vx, vy meanwhile
- `createFire.stream`: What bursts streams away from the place where it burst: a flame whose root stays there while its tongues are torn out along dx, dy, dz. Some of them with one root are one fire, not many small ones that fly apart
- `createFire.stream.f`: little soot: they lie on each other, and one would black out the next
- `createFire.flame`: a tongue of burning gas that is thrown from x, y, z along vx, vy
- `createFire.shed`:
  - what is left behind on the way: a little dark smoke and embers. Its tongues tear off in the shader: single cards of flame stood in the air like scraps, and they cost two more draw calls. A phone leaves nothing behind in the air. Counted by the metres it has flown, so a slow picture leaves as much as a fast one
  - only where it really touches the plates: a dark smear, each piece of it another size, or it would be a row of dashes. Without heat of its own: glowing it was a red line on the floor
- `createFire.charge`: Fire gathers between two hands. To be called once per picture, from the first step of the throw to its release: a and b are the two hands, k how far it has come (0 to 1), radius and hot as the shot will have them, dir where it will fly. When the calls stop it goes over into the shot of this side, or it goes out by itself: the one who held it was struck
- `createFire.charge.gap`: hands that are far apart do not hold it between them: then it lies in the one that will throw
- `createFire.born`: a shot of the rules that is seen for the first time. What was gathered goes along with it, from where the hands are
- `createFire.born.hx`: a push of hot air, embers, and flames that lick on from the hands
- `createFire.fly`: where that shot is in this picture, and how far it came since the last one
- `createFire.gone`: that shot is over. went: 1 a body, -1 steel or another shot, 0 nothing was in its way
- `createFire.splash`: It bursts against a body and flows around it: most of it behind, a part in front, all of it on with the flight, above and below
- `createFire.split`: A guard splits it: most of it goes up over the arms, some past both sides of the one who holds, a little under them
- `createFire.meet`: Two of them meet and blow each other out. Neither can go on, so the gas is pressed out between them: one body that climbs, tongues from it up and to both sides, never the same way round
- `createFire.fade`: It has burnt out, or met the barrier: nothing bangs, the gas tears apart and its last tongues climb
- `createFire.update`:
  - once per picture, before the layers are sent to the graphics card. t: seconds on the clock of the fight
  - nobody asks for it any more
  - embers and small tongues are drawn in from all sides and get faster on their way
  - later the hands move too fast: tongues would stay behind where the hands were
  - what burns lights the fighters it passes, the floor, and with a second lamp behind the fight the hall

## src/fx/flash.ts

- Light without matter: the white-hot core of a blow, a torn fan of needles that points along it, the glint of a blade, a beam. All uneven, all gone after a few pictures. They run on true time, so they burn through a hit stop. And one thing that stays: a ball of fire that is gathered, flies and tears apart (fire.ts). It keeps the first places of the pool, is written anew in every picture and runs on the clock of the fight.
- the heart lies near the front end of its card, the rest is room for what the speed tears back. Seen from behind or from the front the tail is short
- what is hot climbs
- core: torn, thrown forward, white inside, orange at the rim. Short at the back, and in some directions nothing burns at all: petals all the way round would make it a sun. Its tongues bend and break off, straight ones make it a star
- it bursts from the rim inwards and never lies on a body as a red stain
- needles: single thin lines of light, long ones along the blow, a few across it, none like the next. Each has one width in metres and a point at both ends: cut out by angle they would grow into boards on their way out
- the glint on steel: one long hair of light, one short
- `VERT`: iA: place, start iB: direction (for a beam: the way to its end), life iC: size at the start, at the end, power, kind iD: colour, seed iE: near, turn, clock, bare (a core without tongues). vCol.a: bare, for needles half the size of the card in metres fire is measured in its own radius: iA: place, moment it was lit iB: the way it flies iC: radius in metres, how much soot is in it, power, kind iD: how far it is torn apart, how much the speed pulls it out, heat, seed. All of them 0 to 1
- `blaze`: Fire in a wind. p: metres in radii of the ball, x forward, y up. Everything in it is carried back by the wind, folds over and breaks off: no line of it stays where it is, so there is no ball to see, only gas that burns brightest where it is thickest. The light is the heat, the cover is the gas itself: in the middle nothing shines through, and round the flames lies soot, or fire before molten steel would be a hole in the picture
- `x`: the gas goes back through the ball. thin: the speed pulls its folds out into tongues
- `gone`: heart: there it stays thick, or it would open into two ribbons. snap: the tail breaks into pieces that go on burning alone, or it would be a ribbon
- `hot`: the smoke thins out before the end of the tail: over a light floor a thin dark end is a black ribbon
- `q`: its edge is torn by noise in the plane: broad noise round the angle makes petals. Only fine short hairs go round it
- `g`: three groups, each from a root of its own: lines that all meet in one point are a star
- `c`: they come off the middle, each at its own pace, fly out and get thinner and redder. Paler ones would stand there like scratches on the lens
- `KEPT`: so many fires can burn at once: two that are gathered, two or three that fly, and what has burst
- `Flash.constructor`: how far away a fire is, so that the lens does not melt it into the hall behind it. It is drawn only while one burns
- `Flash.burn`: a fire that stays: place i of the first ones, written once per picture for as long as it burns. at: a list with its place, way: where it flies to. lit: the moment it was lit, on the clock of the fight. dirt: how much soot is round it
- `Flash.cool`: the fire at place i is out
- `Flash.add.t`: each ends on its own clock

## src/fx/forge.ts

- What comes down from the crane: the chain somebody hauls on, the casting that hangs from it red-hot, its light on the place where it will strike, and the lumps it breaks into. Real shapes, lit by the lamps of the stage, and only drawn while there is something to see. Their fire, dust and sparks come from the layers of the blows (index.ts).
- `CASTINGS`: LINKS: of each chain that hangs down to a hand, TAIL: of the one a casting hangs on. DOWN: steps in which it is let down from the crane
- `FRAG`: iron out of the fire: a rough black crust, and it glows where the scale has sprung off and in the cracks, brightest in the middle of its sides, because edges cool first. iFade: how dirty, heat, seed
- `w`: cast in sand
- `float`:
  - and it mirrors next to nothing
  - stone mirrors little
- `g`: tread plate: bars that lie crosswise. Only its torn sides glow, and they eat their way in a little
- `split`: in a place without a steel floor: a slab of old stone, split across once, with moss that grows in from the joints
- `FLOOR_V`: the light of the hot iron on the floor below it, in the shape of the iron: so scratches and wet places show in it, and one sees exactly how far it reaches. The nearer it comes, the smaller and harder it is
- `casting`: a die of cast iron: wide below, a collar and an eye on top. Eight corners on every height, flat sides
- `lump`: a torn lump: about one metre across, so its size is the scale of its place. Round enough to be a piece of slag and not a cut stone: its corners share their normals
- `irons`: so many pieces of one shape, all in one call. Its `fade` says for each: how dirty, heat, seed
- `Forge.link`: one link from a to b, every other one turned by a quarter
- `Forge.hang`: the die at a height, slightly turned, on its chain. torn: how far the upper end has run up since the catch has opened, below 0 as long as it holds
- `Forge.move`: they fly, knock on the floor, roll out and go dark. land(q, hard): one has touched the floor
- `createForge`: The part that knows the fight: who holds a chain, what hangs over whom, where it has struck
- `createForge.chains`: the two chains. low: how far the lower end is above the hand, up: how fast it goes away again, x: where it hangs from
- `createForge.falling`: what is in the air in this picture
- `createForge.haul`: somebody has hold of the chain: hand is where, once per picture. Not called any more: they let go
- `createForge.loose`: the haul itself: the catch of the crane opens
- `createForge.fall`:
  - all castings there are: [{ id, x, y, k, fall, wide, hot }], k below 0 as long as it still hangs. once per picture
  - what springs off it comes down before it does
  - the air burns behind it, and stays behind
- `createForge.crash`: it has struck and flies to pieces. on: 'floor', or what else was in its way
- `createForge.crash.p`: burst on a body high above the floor, it warns nobody any more: only its last soft light is left there
- `createForge.update`:
  - once per picture, before the layers go to the card
  - it is let down to the hand, and runs up again when the hand is open

## src/fx/glsl.ts

- `HEAD`: Pieces of shader code that the effects share.
- `SHARED`: clocks: x matter (slowed time), y true time. uPix: how large one pixel is, one metre away. Lamps of the stage, and the lights the effects cast
- `path`: a thing that flies, is slowed by air and falls
- `slim`: a spark, a needle and a drop are as wide in the picture as in a fight, however close the camera of a scene stands: 1 where one sees 2.4 metres of the hall or more from top to bottom
- `closer`: the depth of a point that stands 'near' metres closer to the camera, so that an effect is not cut by the body it belongs to
- `born`: for the pass that only tells how far away things are: nothing is nearer than the place where it was born, because that is what the lens looks at. Whatever flies at the camera would count as near, and the lens would melt it, with all that is behind it, into a smear of foil
- `glow`: 1 white-hot, .6 orange, .3 dark red
- `LIT`: how much light a small surface turned to n gets, from lamps, sky and flashes

## src/fx/index.ts

- Hit effects: what a blow looks like. Every layer lives in its own fixed pool on the graphics card; this file says which layers make which blow, how big they are and when they come.
- `createFx.deep`: the copies that only write how far away an effect is (layer 3) let the grey and the dark of a scene tell it from the hall behind it. A phone does without them: 6 % of a picture, and nobody could tell the two apart
- `BLOW`: core, fan, jet, bend: metres. fine, long, slag, embers, sweat, blood, rags, dust: how many. speed: metres a second, life: how long its sparks live. lamp: candela, fade: how fast it dies
- `fire`: a ball of fire: little steel in it, much that burns. The flames that flow around the body come from fire.ts
- `THIN`: many blows in one scene: the smoke of each stays small, or the next one is not seen. But a scene holds a hard one up to half a second, three times as long as a fight does: its fire burns longer. The rules call all of them solid but the last one, so solid is hardly thinner there
- `STUFF`: what flies depends on what was struck: how much of each, how cold its sparks are, torn: how much torn dust, the colour of its dust. A touch device never gets more dust than before (its puffs are large, and they cover each other). Cloth gives three times the dust and far fewer sparks: all pieces together, no blow throws more than the same one on Grok (test/blood.test.ts counts them)
- `BODY`: what each recorded body wears at the head, the body and the legs. The same split as in src/audio/wear.ts, so that picture and sound say the same. A new fighter gets a line here and one there
- `surfaceOf`: a blow from above meets the head, one on somebody who lies there the body. Bodies that are not recorded have no line and keep `WEARS`, which goes by the family they move like. Dawn Mage has one body only and it is never recorded, so her line is the same in both
- `createFx.ko`: where plate or steel was struck no blood comes out, but the mouth still bleeds: there is a man in it. Only the hull is dry altogether. The last blow bleeds more than the others: the root of `blood`, so cloth gives 16 drops of 22 and rubber 10
- `LINT`: no place changes this colour: it comes off the cloth and not off the floor, so it is not `PALE`
- `AIR`: how bright torn dust shows in the light that falls on it
- `LIMBS`: what sweeps the air: its end, the joint before it, and the tip behind its end (a bone, or metres), how many metres it usually sweeps, how thick it is. Legs first: while a leg strikes, the arms only keep the balance
- `LOW`: a hip lower than that lies on the floor
- `createFx`:
  - touch devices load smaller pictures and throw half as many sparks and drops
  - the wet floor mirrors sparks, flashes, steel and stones, but nothing that is thin or lies on it
  - what the skills throw: see craft.ts. draw: a bow of fire between the hands of somebody, once per picture until it is let go
- `createFx.strokes`: thin things come after the air of the stage, which uses the orders up to 33
- `createFx.jobs`: heads: where they were in the picture before. spit: what a blow to the body will drive out of the mouth. sent: what each side threw last
- `createFx.now`: awake: 0 not yet, 1 in the next picture, 2 drawn, 3 done. woke: how much the warm-up has thrown. guest: a real blow has come in between
- `createFx.dots`: how large a dot is in the picture that is drawn right now: the mirror, and the picture of a slow machine, have fewer dots than the canvas, and a spark must never get thinner than one
- `createFx.broken`: the floor breaks. Where it is broken already it does not break once more: the last twelve places
- `createFx.steelAt`: where the hall is hot: the stream of steel, the mouth of the furnace
- `createFx.spray`: what falls out of a ball of lightning: gold that rains to the floor
- `createFx.slid`: Whoever is driven back brakes with the soles. The match does not tell that anybody slides, but one sees it: after a blow or a guard a foot low over the floor goes fast the way of the blow. Who strikes is only driven back when the other stands at the barrier
- `createFx.scrape`: where the foot came to rest or left the floor
- `createFx.brake.x`: while time stands still the body only trembles
- `createFx.brake`:
  - the first picture after a guard can carry a foot along by a quarter of a metre
  - it waits until a sole is on the floor
- `createFx.calm`: whoever is struck swings no more: the leg that falls out of its kick would draw a white sickle on the floor
- `createFx.nextLimb`: Automatic swings use 100–119, blades 2000 and chains 3000. Keep custom bones separate even when a caller emits both kinds in the same frame.
- `createFx.below`: the head of the one who is struck, if the blow did not land in the face
- `createFx.eyeOf`: It pours over some pictures, strong at first, from wherever the head is by then: a head that is thrown round draws an arc. The mouth lies under the eyes, and the face looks across the line from the skull to them. f: which way the body faces, because the bodies are mirrored. A body without eyes (a mask) looks across its neck
- `createFx.pour`: the last blow of a match, but not in the face: it drives a gush out of the mouth
- `createFx.eye`: how much of the hall one sees at a place: 1 in a fight, less when the camera stands close. There a core would be a white cloud and every ember a grain
- `createFx.aside`: In a fight the lens sees every blow from the side. In a scene it may look along it: then the body hides the fire, all sparks fly away from the lens or into it, and what is left is a star. Whatever is thrown between aside() and flown() is laid out anew around the place of the blow: it flies across the picture, to the side where it was going anyway, and what belongs behind the bodies lies behind them for this lens too
- `createFx.blow.volt`: she strikes with lightning. The fire of the blow burns blue then, most sparks are blue, and no steel melts
- `createFx.blow.lump`: white-hot only where it strikes, and torn off along the blow in lumps, each smaller than the last and each gone at its own moment. One large core is a round white sun that hides the fire behind it
- `createFx.blow`:
  - while the two stand still, the place goes on throwing sparks
  - a blow to the body bleeds nowhere, but it drives spit out of the mouth
  - the bodies stand in the light of the fire, warm and modelled from the side to which it flies. Otherwise it looks laid on top of them
  - the core itself, for two or three pictures. Both stand an arm's length before the bodies: any closer, and a hand that is held in front of them burns out to a white patch
  - the fire itself: behind the bodies, so it lights the floor, the machines and their edges, for as long as it burns
  - a hard one throws its light on those who stand behind the railing
  - the air stays hot for a while where the fire was
- `createFx.blow.over`: a lamp right above the floor would burn a white patch into it
- `createFx.hit`:
  - somebody is hit. kind says how, dir where to, power 0..1.2 how hard, who takes it. what: skin, leather or steel, if it is known better than from the level
  - the ball itself is gold, and so is what rains out of it
- `createFx.hit.bolt`: a bolt that lands is a blow like any other, only that lightning strikes
- `createFx.hit.up`: the blow that ends it is a crushing one, whatever move it was, and throws everything up through the picture, also when it was a foot down at the shin
- `createFx.ko`:
  - the blow that ends it: a wall of sparks, sweat, slag and blood that hangs in the air while time nearly stops
  - the second wave of fire comes a moment after the first, further out and larger. It lights both bodies from behind
  - what glows keeps its heat through the slow motion: embers hang in the smoke, and scale that the blow shook loose overhead falls through the whole picture, where there is something overhead. It is already in the air around the blow, wherever that is, or it would arrive too late
- `createFx.block`:
  - steel on steel: hard, small, cold, and it comes back at the one who struck
  - no steel in it: arms that hold against gas throw no cold sparks
  - glowing crumbs hang in the air, sweat flies off the arm that holds
  - a guard that holds the hardest blows gives way for a moment: tongues of sparks break out past it on the side of who holds, and the load goes down through the legs into the floor
- `createFx.block.bolt`: lightning sprays off an arm in its own colour too
- `createFx.block.secs`: steel grinds on steel until the stop is over: out of the gap between boot and guard, upwards and downwards. Without it a guard would be empty after three pictures while both still stand there
- `createFx.parry`: turned aside in the last moment: one hard fan of sparks, and the picture bends for a moment
- `createFx.parry.ball`: back at the one who struck, wherever that is
- `createFx.parry.secs`: and the two stand there for a quarter of a second: the steel goes on grinding at the place, with small white-hot cores one after the other and a lamp that flickers with them
- `createFx.dust`:
  - feet and bodies on the floor. kind: land, dash, step, fall
  - a body that lies in the air falls: its head is hardly higher than its hip. The match knows it a few pictures before one sees it lie there, so its dust waits until the hip is down. Who stamps or leaps stands upright and gets his dust at once
- `createFx.thud`: a body falls flat on the plates: it squeezes out what lies under it along its whole length, dust and water, and grit hops. No sparks, skin and leather strike none
- `createFx.slam`: a body or a fist strikes the plates of the floor. The crust on them breaks: pieces as large as a hand hop and turn over, small ones fly. Water and dust are squeezed out to both sides, sparks run low over the steel, and for a moment the place lights the one who fell from below. The cracks stay dark: a body does not heat the floor, only the wave from below does
- `createFx.wall`:
  - thrown against the barrier. Its two tubes ring: sparks leave them in sheaves, and what sat on them jumps off along the whole length: rust, water, dust. The fire stands behind the back that hit them
  - it is knocked out of the one who hit it
  - a back strikes along the tube, not at one point: two uneven flashes, the second a moment later. A third on the lower tube would stand there alone like a firework, there it is enough that the steel scrapes
  - steel goes on scraping under his weight
  - close to the steel, so one side of the body is bright and the other stays dark
- `createFx.wall.s`: the upper tube. Somebody who flies over it hits what stands behind
- `createFx.burst`:
  - a flying thing meets another, or its end
  - the ball: struck, lost, met by a shot, or only gone out at the end of its way
- `createFx.burst.ball`: two shots met, or one has come to its end alone. A ball that survives is still in the list of the rules and burns on
- `createFx.shoot`: somebody throws. What is thrown at a body right in front of it never flies in any picture: then this is all the hit knows about it
- `createFx.casts`: casts: what somebody has in mind who begins a move. The ball of lightning is wound up in another way than the bolt from: so far the wind-up has come already when it turns out to be a ball
- `createFx.gather`: Fire gathers between the hands of somebody who is about to throw it. Once per picture until it leaves them: where(bone) as in follow(), k how far it has come (0 to 1), radius, hot and dir as the shot will have them. fx.charge(side, a, b, k, radius, hot, dir) does the same for two places of your own
- `createFx.shots`:
  - everything that flies right now, once per picture. a: how far the picture is between two steps of the rules, for what must not stand still in slow motion
  - A restored replay can already have a bolt in flight, without a launch event.
  - what is hot lights the floor and the fighters it passes
- `createFx.shots.back`: the shutter is open for a little more than half of a picture. While everything stands still, the smear stays as it was
- `createFx.lash`: the chain: on while it is out, from the fist to its tip
- `createFx.limb`: a limb moved from one place to the next during the last picture. speed in metres a second
- `createFx.follow`: the same for a whole fighter: where(bone) gives a place in the world. Once per picture. swings: this one strikes. Who gets up, falls or is thrown moves as fast and leaves no way behind
- `createFx.follow.took`: in the picture in which a blow lands time stands still already, but the fist has just made the last and fastest piece of its way
- `createFx.follow.hip`: a flash step in a scene carries the whole body along faster than anybody runs. Every smear would be a bar of light across the hall, so there is none
- `createFx.follow.out`: further than that nobody swings: the pose was changed
- `createFx.blood`: the third part in the measure of the other two: spurt() brings the whole way to length one before it gets its speed

### For the cut scenes

- `createFx.beam`: a white-hot line from one place to another
- `createFx.lamp`: a lamp that shines as long as it is asked for in every picture. key: which one
- `createFx.sparks`: like a grinder: a stream of sparks. seconds 0 stops a stream that was started at the same place
- `createFx.rain`:
  - freeze 0: it falls, 1: every drop hangs in the air. amount 0 ends it, red 0..1 is how much blood is in it
  - under a blue sky no drops of water hang in the air, drops of blood still do
- `createFx.gore`: how much blood: 'full', 'low' or 'off', which throws sparks and dark dust instead. The settings of the game know only true and false. `fx.gore('off')`, `fx.gore = 'off'` and `fx.gore = false` all turn blood off. `fx.gore.level` reports the current setting.
- `createFx.update`:
  - dt: slowed seconds, real: true seconds. During a hit stop dt is 0: the bodies stand still, but matter shoots out and then creeps, so that the blow hangs in the air until time runs on
  - whatever flies up between two updates was not thrown by the warm-up
  - what was only thrown to be drawn once goes away again. Has a real blow come meanwhile, it stays, and the rest dies by itself far away
  - the first picture, nothing flies yet
  - a scene holds a blow with a hundredth of the pace, not with none: what bursts there goes on as it does in a fight, or it would freeze in its first picture. Wanted slow motion is never below a tenth
  - what falls is told anew for each picture, so it has to be there in the one that is drawn as well
- `createFx.warm`: the next picture draws every effect once, unseen: shaders are ready and pictures are on the card before the first blow. The first update does it by itself if nobody called it before. Every call does it again: while the game loads the first one only builds the shaders, the second one is really drawn
- `createFx.pave`: the floor of another arena: what is torn out of it is steel or stone. within: only as long as draw() takes, with one plate in the picture, so that its shader is there before anybody tears one out
- `createFx.clear`: a new round: the air is clean, the floor remembers. clear(true) for a new match washes the floor too
- `createFx.met`: what has stopped a shot: 1 a body, -1 steel. It is written on the shot that flew there, for this one picture. by: who threw it. A burst names nobody: there two shots have met, or one has struck the barrier It gives back the ball of fire among them, if there is one, and leaves in `met` what else was there: shots of both sides, others than fire, and the middle of them
- `createFx.burning`: the ball of fire that a hit or a guard speaks of: the one that flew there, or the one that was thrown so near that no picture has shown it
- `createFx.left`: the middle of a hand: the joint is at its root, so a little further along the arm
- `createFx.spill`: three blades have come to the end of their flight. Steel sends them back, hard: a guard, armour, another blade, the barrier. A body lets them go on, and they come out behind it. If nothing stopped them, the round is over, and they fly on and fall. Always past the fighters and never before a face. They turn over, jump on the floor and lie there until they are cold
- `createFx.FALLS`: every effect once, a kilometre away. It has to be a real picture of the game: the mirror, the shadows and the lamps of the scene each need their own shader
- `createFx.wave.tall`: the plates break open: a tongue of fire and dark smoke out of every crack, dust to both sides, stones, sparks, and a lamp that runs with it
- `createFx.work`: what a source gives off during `t` seconds
- `createFx.work.all`: many jets at once share the pool, or the last one would erase the first
- `createFx.whip`: sparks spring off the links while the chain runs out

## src/fx/lamps.ts

- Light, both ways: finds the lamps of the stage so that smoke, drops and stones are lit like everything else, and keeps the up to four lights the effects cast themselves.
- `SPARE`: where a stage has fewer than three lamps of its own (baked light): key from the front left, warm from the pour behind, cold from the roof
- `Lamps.constructor.u`: hall: the numbers of a stage with molten steel (uPourAt, uDoorAt, uHot, uDoor)
- `Lamps.constructor.wet`: it rains here: the stage has a number for it (rain)
- `Lamps.constructor.src`: what the effects cast. Each source fades by itself, the four strongest are shown
- `Lamps.measure`: a place that has room for four short lights of its own (uFlashAt, uFlashCol). The stage takes the same list in its own update, but that runs before the effects and so shows the lamps of the picture before. Written here as well, the hall is lit in the same picture as the blow The light of the place itself, measured in the bake (stage/light.ts): every fighter carries it in the numbers of its materials (userData.u). up: what comes from above, down: what comes back from the floor, both with a share from the sides, in the middle of the ring at knee height. open: 1 under a blue sky
- `Lamps.power`: how bright a lamp is at chest height in the middle of the floor. Leaves the way to it in v
- `Lamps.cast`:
  - source `key` shines from now on. power is in candela, like a three.js point light. fade: how fast it dies, per second. flick: how much it flickers, 0 to 1
  - a lamp without a place would turn everything it is asked about white
- `Lamps.update`: the first pictures of a fight come before its bodies know the light of the place. Measured again each time: another arena and the dark of a super change it

## src/fx/lightning.ts

- `profile`: All six channels of each discharge share a single mesh. The halo is linear HDR colour, so the floor reflection, bloom and lens use the actual filament.
- `sun`: The ball: white in its heart, gold like the seal of her palms, and nothing of it left where it ends. Share of the radius, then the light
- `dawn`: steps until it has its full size, and how high it leaves her hands
- `createLightning.used`: Index one invisible row at each end to join independent strips with zero-emission triangles. Quantize noise to ticks to avoid shimmer at 120Hz.
- `createLightning.cast`: A softer return from the lit floor, following the same envelope.
- `createLightning.seal`: Dawn's segmented seal turns in the plane of the palms, tipped toward the fight camera so both seats see the gold rim and the blue counterturn.
- `createLightning.globe`: A round light. Its rim is never the same twice, so it boils instead of standing there like a lamp
- `createLightning.crawl`: A filament that crawls over the ball, on a circle that lies as the seed wants it. What runs over the far side is behind the light
- `createLightning.ball`:
  - The ball of lightning in one picture. ring: hoops of gold like her seal, as long as she can still strike it and send it off
  - it reaches for what is near, never down: there is nothing under it
- `createLightning.burst`: It bursts: what held it together runs out to all sides. Real seconds, like the blows
- `createLightning.last`: the ball that was there last: how big it was, and how many seconds it still had
- `createLightning.leave`: it leaves her hands without a bang: the light of the palms goes with it
- `createLightning.charge.x`: the ball comes to be between the palms, and both hands feed it. from: so far the bolt was wound up before it became one
- `createLightning.met`: Her fists and boots carry the charge. What is left of it runs over the body it met while both stand still. Real seconds, so it never freezes.
- `createLightning.crackle`:
  - the storm is ready: two arcs run from the fist down the arm to the shoulder, one after the other
  - over the body, away from the fist
  - and a short one back along the arm
- `createLightning.parts`: Whom the ball has caught stands under current: threads run from joint to joint and leap across, less and less, as long as the ball holds them
- `createLightning.ready`: At a confirmed hook, two blue slivers run back towards the casting hand during hit stop. The warm strike itself stays visible between them.
- `createLightning.discharge`: one fan, back the way it came. Several of them around one point are a star

## src/fx/liquid.ts

- Sweat, water and blood: strands, born at one place with two speeds, one for the head and one for the tail, so they stretch, curl, thin out and tear into beads as real drops do. They shine in the lamps of the stage.
- clear water: almost only light. A sheet shows at its rims and folds
- a fire behind it shines through
- thin blood lets the light through, a thick drop is darker, but both are a strong red, also where one looks along the surface: it mirrors the hall there. A black piece before skin would look like a hole in the body. Its edge is no line: one sees the hall through it
- a dot inside its edge, see splash.ts. What is hardly wider than a dot goes soft together with the hall behind it
- the lamp in it is a point, however large the drop is in the picture. A larger drop has a weaker one, or the light would burn out to the edge of its card and be a white square
- `WET`: how water and blood look once their thickness and their slope are known
- `fine`: a highlight smaller than a dot of the picture is spread over the dot, or drops turn into pink sugar
- `form`: a drop only a few dots wide has no lit and no dark side, or it gets a black pupil in its middle
- `skin`: a quarter as bright as skin in the same light, or it is red paper; beside a strong lamp it goes up slowly
- `box`: the row of lamps over the ring, seen in its upper side: without it one sees no form, because the strong lamps stand behind it
- `VERT`: iA: place, start iB: speed of the head, end iC: speed of the tail, half width iD: what, seed, tear, curl
- `hold`: a loose drop is pulled together by its own skin: most are round, few are drawn out
- `drop`: 1 for a round one, 0 for a thread with beads
- `fast`: what flies past while the shutter is open is spread over its way: a fast drop is a faint streak with a head, not a long bean
- `vAt`: a strand breaks into beads, the longer the more, but it never disappears
- `near`: right before the lens a drop is only a blur nobody sees, not a bean of glass
- `turn`: y: how thick it is. a drop wobbles, now and then it throws the lamp behind it straight into the lens
- `r`: beads that stand in a row at the same distance look like a dotted line
- `land`: how many seconds until something that starts y metres above the floor with the speed vy lies on it, and how far it has flown by then for each metre a second
- `Liquid.constructor.when`: where drops of blood land, so that the floor keeps them. One entry per place in the pool
- `Liquid.add`: head and tail speed, half width, seconds. tear: how fast it breaks into beads, 0 for a drop, curl: how much it bends
- `Liquid.update.now`: last: when the last one that is still in the air lands, -1 when nothing is

## src/fx/marks.ts

- What stays on the floor: blood, sweat, burnt spots that glow out, cracks and dents. A fixed number; the oldest give way.
- flat: a seed that is interpolated differs in its last digit from line to line, and every random number made from it flickers
- planks that were struck: they split along their grain, each split with a beginning and an end of its own, and next to it the wood is torn open and pale
- where a sole was driven over the plates: scratches side by side, each with a beginning and an end of its own, down to the bare metal, and between them the dirt it pushed along. It starts sharp where the foot was fastest and thins out where it stood
- what a torn sheet leaves: the same picture, late in its life, with gaps where the floor did not take it
- a crust that gave way. Never a star and never a drawing of black lines, which looks like barbed wire at the flat angle of a fight: its pieces are small in the middle and larger further out, the gaps are thin and not all of them open. What one sees are the pieces: each has tilted a little and takes the light another way, and some are gone
- `VERT`: iA: x, z, angle, start iB: size, stretch, what, seed iC: end, how strong, heat, height
- `blot`: a drop that burst on the floor, 0 at its edge. len: 1 straight from above, a round body with thrown points, 2 and more for one that came in flat, whose blood ran on into a thin tail with a bead before it
- `stain`: blood on the floor. deep: how thick it lies, g: its slope. While it is wet the lamps stand in it as small points, then it goes dull and darker. The lamps hang over the ring: back at the wheels it is dark and hardly shines
- `me`: how far it is to the next border, which one that is, and which one the eye meets when it looks on into the hole
- `there`: a piece that is still there: darker or lighter than the floor by what its lean does with the lamps, with a broken edge that shines
- `seen`: a hole: the far edge of the crust, freshly broken and pale, and under it the dark plate
- `Marks.constructor`: book: the pictures of torn sheets, see splash.ts

## src/fx/matter.ts

- How matter leaves a blow: sparks, slag, sweat, blood, torn smoke, dust. Every helper throws a handful along a direction, never evenly and never in a circle.
- `LIES`: what lies on a floor, light and dark: powder of its own stone, or the sand that the wind blows over planks
- `JET`: where the air goes that a body squeezes out against a barrier: along the blow, up, how strong
- `createMatter.paved`: what the floor of this place is made of, 'stone' or 'wood'. Else it is steel
- `createMatter.way`: a way that leaves the blow: a is the angle to its direction, b goes round it. The result is left in wx, wy, wz
- `createMatter.lies`: the dust of a blow takes the colour of what lies on this floor. bite: how much fire nails strike out of it
- `createMatter.held`: matter in a hit stop: how fast it goes t seconds after the blow, and how far its clock has come by then. The same numbers as in update()
- `createMatter.shower`: hot sparks of a blow: most go on with it in two or three bundles, some leave across it like sparks from a hammer, few come back
- `createMatter.shower.hand`: as wide as the fist or the boot that struck. Lines that all meet in one point are a star
- `createMatter.fan`:
  - steel turned aside: a hard fan in the plane of the picture, eight fingers of different length with gaps between them, and loose sparks everywhere
  - they keep their heat for as long as the two stand there
- `createMatter.grind`:
  - steel grinds on steel for as long as the two stand still: sparks go on leaving the place in tongues that wander, many at first, then fewer and fewer. They are born and fly in true time while all other matter creeps, so each is given the pace of the moment it is born in. secs: how long
  - many thin orange ones and few white ones: all alike they glitter like confetti when they fly at the lens
- `createMatter.grind.a0`: each tongue has its own root, and the roots wander: from one fixed point it would be a sparkler
- `createMatter.rail`:
  - a barrier of steel that runs away from us and is struck. The place itself throws a torn fan over the tube and on with the blow: how many sparks go a way and how far they get has holes and peaks, so no star stands there. Then the blow runs along the tubes: posts and links of the chain knock one after the other, and what was hot rains down
  - the links knock along a hand's width, or a tuft stands there like a shuttlecock
- `createMatter.shed`:
  - what sat on a barrier jumps off along its whole length when somebody hits it, first where the blow lands and then on and on to both sides: rust and soot that slide down from the tubes as a curtain with holes, flakes, drops of water
  - beside the body they leave with the blow: dark flakes before skin look like holes in it
  - narrow streaks that fall. A wide veil would hide the tubes, the chain and all who stand behind them
- `createMatter.embers`:
  - tiny glowing scale that hangs in the warm air of the blow and goes out one by one
  - scale glows orange, only a crumb here and there is white
- `createMatter.slag`: white-hot drops that bounce
- `createMatter.whip`: liquid that is flung off, as from a head that is thrown round: a few arcs, each a torn cord of threads with fine drops along it, and loose drops between them. In slow motion one sees every one of them hang there
- `createMatter.whip.long`: short threads: one that spans the arc breaks into a dashed line
- `createMatter.sweat`: sweat torn off the skin
- `createMatter.blood`: blood that a blow tears off. With blood off, sparks and dark dust take its place. hard: 1 to 2, how hard the blow is: its sheets are faster and already out of the wound when the picture stands still
- `createMatter.blood.last`: torn sheets that become threads and drops. With the last blow of a match it is not left to chance: two of them are wide, face the viewer and tear slowly
- `createMatter.spurt`: blood under pressure out of a cut: it does not burst, it is pumped. Three to seven pushes, each a narrow brush of threads that the next one follows on nearly the same way, and beside them jets that sway, grow weaker and break into drops. k: how hard, .3 to 1.4
- `createMatter.hang`: what stays in the air near the bodies while time crawls: slow drops that shine, and scale that glows on
- `createMatter.spit`: out of a mouth on its way from a to b, along f, with the speed v of the head: mostly fine drops, some short threads, few heavy ones. red: how much of it is blood
- `createMatter.jet`:
  - smoke torn along the blow: one breath behind the bodies that burns at first, a thinner one in front
  - more of it further out, one after the other: most with the blow, two across it. The further one leaves the way of the blow, the smaller, longer and cooler it is: tongues that hang on the one fire, never a second blast beside it
- `createMatter.lick`: the place itself burns on in front of the bodies while they stand still: a few short tongues that lick along the blow, in true time, and never two of them alike
- `createMatter.rags`: rags of smoke that roll away from the blow: many with it, a few across, gaps between them, no two alike
- `createMatter.plates`: a body against a barrier on side s: the air between back and steel is squeezed out in four jets that carry rust and dust with them, over the tube, under it, on into the crowd and a little back into the hall. None is as long or as thick as the next, and in half a second they are gone
- `createMatter.squeeze`:
  - a guard holds: the air between it and what struck it is squeezed out as dust, over the arm and under it, back to where the blow came from
  - what burns stays at the place itself
- `createMatter.mist`: steam of sweat
- `createMatter.skid`: a sole that is driven over the floor. f: which way, s: how fast, from a to b since the last picture. It ploughs the dust before it, which shoots out low ahead of the heel, brakes and stays behind as a torn track; its nails strike sparks out of steel, out of stone only a few, and it throws up the wet that lies there. nails: how much steel is under it. q keeps what is still owed, so that it is the same at every number of pictures
- `createMatter.press`: the load of a blow that somebody holds goes down through the legs: under this sole dust is pressed out to both sides, more of it the way of the blow, and grit jumps. big: 1 for a heavy blow, more for a super
- `createMatter.gush`: rain lies on this floor: what strikes it drives the water out to side s. Low torn sheets that open and break, before them and over them drops of every size, each with a way of its own, and behind them a thin breath of spray. n: how much, big: how fast, wide: half the length of what falls
- `createMatter.surge`:
  - a heavy body strikes the floor. The air under it is squeezed out to both sides and takes along what lies there: two torn fronts shoot out low over the plates, brake and roll up, with gaps in them, and neither gets as far as the other. Behind them grit jumps up steeply for a moment. big: how heavy, wide: half the length of what falls
  - flat and long, thick at the front and thin behind it, and only here and there a billow stands up in it: many cards as high as they are wide are balls of cotton wool
- `createMatter.floor`: dust that rolls over the floor
- `createMatter.stream`: a direction of its own: leaves it in the list `to` steel that goes on grinding: a hard bundle of long sparks, a loose fan of fine ones round it that the air soon stops, and some that only fall. The bundle swings to and fro and its roots wander: always the same lines out of one point would be wires
- `createMatter.stream.flat`: two directions across the stream

## src/fx/pictures.ts

- `PictureRenderer` supplies only the event target used to restore a texture. A test without a canvas can pass null.
- The pictures of the effects. Each one is unpacked beside the main thread and laid on the graphics card as soon as it is there. After that only the small file stays in memory, for the day the browser takes the card away. const p = picture(gl, url, use) use(texture) gets it with the numbers in its red channel, now and once more after every lost card. What use does with it has to be done when it returns await p.ready true, or false when the file did not come: one effect stays away then, and the game goes on
- `imageOrientation`: what is unpacked already can no longer be turned over on its way to the card
- `can`: can this browser unpack beside the main thread, and does it know every wish? It reads those it knows and leaves out the others without a word
- `beside`: it does not know it
- `fetched`: the file, for the loading bar too
- `again`: a net that stumbles gets two more tries
- `usual`: unpacked by the upload, on the main thread
- `picture`: no renderer, no card to lay it on (test/fx.test.ts)
- `picture.lay`: what is on the card is put away here: the texture keeps its size and says that it has nothing more to give

## src/fx/pool.ts

- A fixed number of things in one draw call. Each is a few rows of four numbers on the graphics card; a new one takes the place of the oldest.
- `strip`: a strip of `parts` pieces: x runs 0..1 along it, y is -1 or 1 across
- `grid`: a quad of n x n pieces that can bend
- `layer`: additive and covering things can share one draw call: colour is multiplied by its cover already
- `firm`: The same things once more, but only how far away they are. The lens melts the hall, and the grade greys it: without this, whatever flies in front of the hall is taken for a part of it, and a clear drop becomes a blurred star. Only their firm middle counts, and it comes after everything else, so it hides nothing
- `Pool.take`: the place in `data` where the next one is written. ends: the moment after which nobody sees it
- `Pool.swing`: lays what was thrown from place `from` on out anew around q.x, q.z: what went to the side now goes along q.ux, q.uz, what went into the depth along q.vx, q.vz. tail: where the speed of a second end is written
- `Pool.flush`: more: something shows although the clock of the pool has run out. Only the places that were used since it was empty go to the card, and an empty one starts at the front again
- `Pool.flush.a`: the last picture was not drawn: its numbers still wait

## src/fx/rain.ts

- Rain for the cut scenes. It has its own clock, so it can slow down until every drop hangs in the air as a small lens.
- `vBig`: how large it is in the picture, and how well it catches the light: most hang there unseen, a few sparkle
- `rim`: blood is no glass: it hides what is behind it
- `Rain.set`: freeze: 0 falls, 1 hangs in the air. amount 0..1, red: how much blood is in it

## src/fx/smoke.ts

- Smoke, dust, steam and hot gas: pictures of a real fluid simulation (tools/fx/smoke.py) that carry their light from six sides, so the lamps of the stage and every flash light them.
- steep, so that a lamp models the billows and does not fill them. In the open the sun goes through dust and comes out of it on every side
- the barrier stands on a steel kerb: a card that runs through it would end there in a straight line
- and what rolls over the floor does not get past it: it would lie like a veil over those who stand there
- the blast flies on with the blow. What splashes back in its pictures would be a tongue that leaves the mouth of the one who strikes
- the last step darkens what stands far behind the bodies, along a smoothstep over metres. This is the same curve backwards: smoke that hides half of the wall takes away half of the dark. So there is no edge where the smoke itself has none. Near the floor it is as far as the floor
- the blow lights its smoke from inside: white-hot near it, orange, then dark red. Dust and what has burnt out take only what is close to them and stay grey: no brown fog
- `BURST`: book: first and last picture, how time runs through it. A flame stays in the first, hot pictures of the blast for longer. Burst and roll start at the left of their picture and run to the right
- `HOT`: a blast that burns stays longer in its first pages, the ones with fire in them, so it burns as long as the blow holds everything still
- `VERT`: iA: place, start iB: speed, life iC: size at the start, at the end, turn, turn speed iD: first picture, how fast it bursts out, pace, how solid iE: drag, lift, near, flags (1 true time, 2 lies on the floor, 4 mirrored) iF: tint, heat iG: how far true time was ahead when it was born, how much longer than high
- `soft`: a strong lamp must not turn smoke into coloured fog
- `cell`: where a picture lies in the book: the blast has 24 large ones in the upper three rows, the others are half as wide
- `window`: the first pictures of the blast are drawn closer, so that they fill their place as well: how much of the whole each one shows
- `big`: 1 for the pages of the explosion and the flames, 0 for the dust that rolls (from 24) and for wisps (from 40)
- `under`: what would go through the floor spreads along it and thins out
- `vAt`: it goes on ageing for a while when a blow holds everything still, so that the hall is seen again soon after
- `vR`: it goes on cooling while a blow holds everything still. A flame hardly breaks up, it is fed from below
- `main`: heat below zero: no fire of coal and steel but the blue-white one of a discharge
- `low`: broad and fine unevenness, and the grain of the powder
- `a`: how solid, heat. The pictures lose half of their heat on the way: what burns through a stop gets it back
- `thin`: what spreads on the floor thins out, its fire too
- `tear`: dust stands on the floor with an uneven foot: a card would end in a straight line
- `raw`: powder is thick: solid billows with gaps between them, no veil that the machines behind shine through
- `far`: it burns hottest where the blow struck and goes out from the edge, and what is left breaks into veins that shrink
- `fold`: a flame is thin sheets of light: they shine where they are folded, in long lines along its way. Without them a torn-off piece would be smooth like a leaf
- `top`: only the first instant is white-hot. A rag that has flown away from the blow glows yellow, then orange: else its heart hangs in the air as a white pill
- `body`: fire hides what is behind it as well, its faint edge does not. Before a blue sky it has to: red light on top of blue is lilac
- `la`: light from right, left, top | front, back, below
- `deep`: the side a lamp shines on is clear, the side turned away falls into the dark but never to black, light wanders inside smoke; thin edges let it through
- `fire`:
  - it goes out by losing area: what is left breaks into threads that get red and thin. If it only got darker, it would hang there as a brown leaf
  - and what hides the sky there glows orange up to its edge, or a flame would have a black outline
- `PACK`: the files hold grey pictures next to each other, so that packing cannot mix them; the card puts them into the channels of its textures once. uIn: how many lie side by side and on top of each other, uRow: which row
- `grain`: soft unevenness that repeats without a seam: three numbers a place, four sizes of waves
- `Smoke.constructor.far`: where it is solid it also writes how far away it is, all of it in one plane behind the bodies. The lens would blur it like the far wall otherwise, and the dark creases of the machines would show through it. Where it thins out, that distance slides back to the wall as far as the wall is seen through it
- `Smoke.constructor.draw`: the genuine way to draw. While the game builds its shaders ahead of time everything that is drawn is left out (view/ahead.ts), and on a slow line the pictures come just then: the book stayed empty, and the whole game had neither fire nor smoke
- The smoke renderer exposes only the operations needed to prepare and draw an atlas. Its test fails on a draw attempt when both images are missing.
- `createPress`: what lays the pictures into the sheets. Its program is asked for when the smoke is made: when the files come, a hundred others stand in the line, and the page stood still behind them for two seconds. It goes when both files are decided, loaded or not, and again after each time the card was away
- `Smoke.pack.from`: 0 how much there is, 1 how it is lit from six sides
- `Smoke.add`:
  - kind: BURST, ROLL or WISP. solid 0..1, tint: the colour of the smoke itself, heat: how bright its hot gas burns. grow: 2 swells evenly, 20 bursts out and then hangs. from: how many pictures of its book it leaves out
  - cold dust stays thin and burnt gas is gone soon: the fighters are what one looks at
- `Smoke.flush`: far ones first. The numbers themselves are put in order, so one draw call shows everything right
- `Smoke.flush.to`: number by number: a view of each cloud would be a new object in every picture
- `Smoke.swing`: seen from behind, right is left: the pictures thrown since `from` are turned over

## src/fx/sparks.ts

- Sparks and slag: lines of light along their true path. They fly, are slowed by air, fall and cool from white to orange to dark. The first SLAG places of the pool are heavy drops of slag. They bounce, throw smaller sparks where they land, and light the floor below them.
- the round ends lie in the picture, also when it flies straight into the lens
- `ROW`:
  - iA: place, start iB: speed, end iC: half width, drag, fall, tail in seconds iD: heat, seed, colour (0 hot, 1 white steel), born iE: how far true time was ahead when it was born, how fast it loses its white heat, how much it cools while the blow holds everything still, how many metres it had flown when it bounced last
  - heavy drops keep their heat longer than thin sparks. While a blow holds everything still, drops cool at HELD and thin sparks at HANG of the usual pace, so that streaks are seen as long as the stop lasts
- `WARMTH`: how hot it is now and how far through its life. It cools in true time, so also while the blow holds everything still. Sparks.warmth() is the same in numbers
- `tail`: no tail before it was born, but one across a bounce
- `p`:
  - once it has hit the floor, the streak begins there: no line with a sharp bend in it
  - it jumps off to any side and has lost most of its speed
- `hot`:
  - far: how many times its own width it flies while the shutter is open. A slow one is a glowing crumb, not a streak. A thin spark that flies straight at the lens is a point, however near it is: as wide as its streak it would be a grain of rice. Most of these points are tiny and orange, one in ten is large and white: all alike they are confetti. Heavy drops keep their size
  - steel burns blue-white at the head. Its tail is gold and goes out red like everything that glows: a pale one would hang there as a grey wire
- `vHot`: white steel turns gold within a few pictures, in true time
- `near`: right before the lens it goes out, and what goes out is red: a white one that only gets transparent is a pale noodle
- `dot_`:
  - how much of its width one dot of the picture takes. Asked before any condition, or some cards do not know it
  - both ends are round
- `a`:
  - a white head, a tail that has cooled to orange
  - near the lens one sees what a spark is: a thin burning thread in a faint glow, uneven and a little crooked
- `core`: the lens cuts the picture along this shape: it is closed and as wide as two dots at least, or the streak gets a hole wherever its middle runs between two dots
- `FLOOR_V`: the pool of light under a drop of slag: it lights the floor that is already in the picture, so scratches and wet places show in it. Thirty drops are born at one place: until they have flown apart each gives only a part of its light, or together they burn a white patch into the floor
- `Sparks.constructor.g`: same numbers, second shape
- `Sparks.add`:
  - one spark. wait: seconds until it starts
  - a blow of lightning: most of them are blue to the end, the rest are gold
- `Sparks.fork`: a spark of steel ends in a twig: n fine arms leave it one after the other on the last piece of its way, mostly forward. All from one point they would stand there like a sign
- `Sparks.swing`: the heavy drops have places of their own at the front of the pool
- `Sparks.land`: seconds until it touches the floor
- `Sparks.update`:
  - also after a long picture, in which a drop may have bounced twice
  - comes to rest and glows out

## src/fx/splash.ts

- A sheet of blood or sweat that a blow tears off: it opens at its weak spots, runs together into threads and breaks into drops. The pictures (tools/fx/liquid.py) show speeds instead of places, so every bit of them flies on its own way like a real drop, and the whole is bent like a bowl.
- millimetres
- every bit flies straight away from where it was torn off, so its picture is drawn out along that way
- a dot inside its edge: the lens keeps what lies beside something sharp sharp too, and round every drop would stand a dark line
- small waves: a smooth sheet would throw one grey patch of light. Waves finer than the dots of the picture would only sparkle. And no side of a small bit is so steep that all of it shines white
- every drop of water shows one lamp only, a cold one or a warm one, and most of them none
- `VERT`: iA: place, start iB: speed of what flies along the blow, end iC: speed of what flies across it, how fast it breaks iD: what, first page, bend, how thick
- `e`: from the last page on the drops keep their size while they fly apart, so they get smaller in the picture. y: metres to a dot, z: how much of its way a bit flies while the shutter is open, w: 1 when only drops may be left
- `page`: how far it has broken up, a number of its own, how often it is wider than the largest drop, how much of its life is over
- `high`: in dots of the picture
- `tear`: no piece of liquid stays large in the air: what is wider than a few centimetres opens at its thin spots until only drops are left. The spots have their size in metres, so the faster a sheet flies apart the more of them there are
- `dx`: the slopes come first: once a dot is thrown away, some cards no longer know them
- `old`: no thread stays straight, and none hangs on to the wound: it sways while it breaks up, its inner end lets go sooner or later, and the fine drops fly in clouds with gaps between them
- `mm`: the skin of a liquid pulls together what is finer than a few millimetres: just torn off it is one closed smooth sheet, and the threads come out as it grows. Sweat leaves the skin as spray from the start
- `share`: only what is large tears: broader than two or three centimetres, however few dots that is in a sheet that flies fast
- `fog`: the finest of it: a red breath in the shape of the splash
- `deep`: how much blood the light goes through, taken a little wider: a drop has no bright rim. Just torn off, all of it is still in one place. Then the skin is thin and bright, and what is left of it is round and dark again
- `Splash.add`:
  - d: the way of the blow, speed of the fastest bits. wide: how far it opens, which: 0..3 a fan, 4 a jet, pace: how fast it breaks up, turn: how far out of the view it may lie, stain: how large a splash it leaves on the floor, in metres
  - its sides always bend towards the viewer: a sheet that goes back into the body is cut off by it, and what is left of it looks like a slit in the skin
- `Splash.add.r`: the blow is laid across the view (index.ts)
- `Splash.add.k`: straight into the lens one would see its edge only: it opens across the view, the loose drops keep the true way
- `Splash.add.a`: turned a little about its way, no two lie in one plane

## src/fx/steel.ts

- Steel that flies: Sable's throwing blades and the links of Mako's chain. Real little shapes, lit by the lamps of the stage. The last links of the chain are red-hot from the fire they lay in, the blades only along their edge.
- only the blade itself, not its smear
- `LINKS`: ghosts: places of one blade while the shutter is open, so many that they melt into one smear. spent: blades that have been knocked away
- `thick`: thin steel is hottest: the edge and the tip. Ridge, neck and ring stay dark. A place in the smear is soft towards its edge, or one would count them
- `h`:
  - near: right beside the flash of a blow steel stays steel, or a blade looks like a leaf of gilded paper
  - hot links glow, dark scale lies on them
- `blade`: a leaf of steel with a ridge, a neck and a ring: 17 cm, tip along +x
- `Steel.constructor.line`: fresh: just thrown, so there is no place yet where a link was before
- `Steel.fly`: one blade. w: the way it flew, turn: how far it turned while the shutter was open. heat: 0..1, how much its edge glows. The oldest place first, so the sharp blade lies on top
- `Steel.drop`: a blade that has struck is knocked away
- `Steel.loose`:
  - It turns over in the air, jumps on the floor and comes to lie flat. shut: how long the shutter is open, ring(x, y, z, hard): it has touched the floor
  - so that it lies flat when it comes down again
- `Steel.lash`: the chain from the fist to its tip: thrown out as a wave that runs to the end and cracks there
- `Steel.strike`: it has struck: it is out to its end

## src/fx/stones.ts

- Small stones, scale and splinters of steel: real little bodies that tumble, bounce and stay lying for a while.
- `VERT`: iA: place, start iB: speed, end iC: size, flatness, spin, seed iD: colour, how much it shines
- `form`: a splinter is long and thin and comes to lie flat
- `main`: broken faces, not a pebble
- `c`: beside a flash a flake is bright, but no snowflake

## src/fx/strokes.ts

- Fire that is drawn: strokes of burning gas along a bent line. A bow, its string, an arrow. One draw call for all of them, written anew in every picture, nothing is made while they burn.
- what is hot climbs: longer tongues above than below
- `MOST`: so many strokes at once; the card is that much wider than the stroke, for the flames on it
- `VERT`: iA: begin, half its width there iB: the point that bends it, half the width at the end iC: end, heat iD: metres long, how fast the gas runs along it (metres a second), kind (0 a limb that burns evenly, 1 an arrow: hot head, torn tail), seed
- `Strokes.add`: from a over the bend m to b. w0, w1: half its width at both ends, metres

## src/fx/trails.ts

- The way of a fast limb, a blade or the chain. A leg that swings sweeps a whole surface, from the knee to the toes: the dust it tears along shows in the light of the lamps like the stroke of a dry brush, brightest where the limb is fastest, each bristle with its own width, its own light and its own end. Never a solid ribbon, a bar or a rod.
- steel: a thin gleam in the middle, and a few hairs beside it
- torn dust in the light, like the stroke of a dry brush: every point of the limb draws its own fine line. Coarse bristles, fine ones and hairs, each with gaps, in a thin veil. It is dense behind the limb and opens with age
- `PAUSE`: at 120 pictures a second only every second place is kept, or the way would be half as long
- `IN`: at: place way: across 0..1, metres along, age 0..1, how strong look: colour, hardness (0 air, 1 blade) dice: how broad this limb usually sweeps in metres, the dice of this way, how broad the strip is here in metres
- `mv`: across times breadth, divided again for every dot: otherwise the two triangles of a piece stretch their picture differently where the breadth changes, and every line gets saw teeth
- `top`: the flash of a blow colours the dust, it does not burn it white
- `gl_Position`: torn air lies behind the bodies, also where a foot has passed in front of them: one looks at the fighters, not at the air
- `s`: y: metres along the limb, px: how many of them one dot of the picture takes. A close camera gets no finer lines than the camera of the fight, or they look like scratches on the lens
- `fine`: the hairs go first: a last thin line would look like a scratch on the lens
- `Trails.constructor.T`: of one way, at every kept place: its direction, the side to which the strip opens, how far, and how far round it has gone since its young end. W, Y: of every row, how long it may be and how far it lies from the next one
- `Trails.add`:
  - one more place on the way `key`. strong 0..1, wide: half the width in metres of a thing that is only a point, hard: 0 air, 1 blade. inner: the other end of the limb, slow: how fast that end is beside this one, broad: how many metres it usually sweeps
  - it stood still for a while: the old way may fade, a new one begins
  - a sharp turn begins a new way: a sheet that folds looks like paper
- `Trails.drop`: whoever is struck swings no more: the ways of these limbs fade at once, in true time. Otherwise they would hang there as long as the blow holds, while the leg stands on the floor again
- `Trails.shape`:
  - Asked once for every kept place and then smoothed: a strip that asks anew at every little piece jumps and looks like lightning
  - both ends go on in their bend
  - how far the limb reaches to the side of its way. A thrust along its own axis leaves a narrow way, a swing a broad one, and no way is broader than its own curve
- `Trails.shape.side`: on which side of its way the limb lies: one answer for the whole way, where it is clearest
- `Trails.trim`: A swing toward the lens or away from it is a tight bend in the picture, however wide it is in the hall. A strip that is broader than its bend folds over there, layer on layer: that shines like a fan of rays round a star. So every row is only as long as the bend lets it be, the breadth changes slowly along the way, and where it had to become narrow there is less to see. And what hardly moves tears no dust along, or all of it would lie on one bright spot
- `Trails.trim.dx`: the piece of the way as the lens sees it
- `Trails.update`: now: two parts matter, one part true time, so that the way hangs in the air while a blow holds and is gone before it lets go
- `Trails.update.m`: back: the first hand's width behind the limb stays clear and the next half metre comes slowly, or the smear would lie on the sole of the foot and on the face it hits. Where the way runs toward the lens (open) or has gone round too far it ends: a spin would draw a ring around the body

## src/fx/warp.ts

- Bent air. These shapes are not drawn into the picture: they write a screen offset (red to the right, green up, 0.5 is none) that the last step of the picture bends itself by. Clear the target to 0.5, 0.5 and draw `group` alone with normal blending; then read the picture at uv + (rg - 0.5) * 0.14. No shape may move a dot much further than the dot beside it, or the picture folds over itself: straight sparks became noodles, and a body next to a parry grew fat. So every offset is a share of the shape's own size, and a shock only pushes away from its middle: whatever flies out of the blow stays straight.
- a shock bends bodies less than the hall behind them. Asked at a few points only and soft between them: among a thousand sparks a hard step tears every outline
- a torn wall of pressed air that runs outwards, strongest where the blow goes
- pushed along the way of a blow or a limb
- hot air: it climbs, and what is behind it swims
- what stands in front of hot air is not bent at all
- `SHOCK`: HAZE stands above molten steel, BREATH is the hot air a blow or a flame leaves behind
- `DEEP`: metres to the bodies and walls that stand there. A spark or a drop before them is thinner than the way to one of the four looks around it, so it does not count: else the bend jumps at its outline and cuts it to pieces
- `VERT`: iA: place, start iB: direction, life iC: size at the start, at the end, power, kind iD: seed, clock
- `vBig`: its radius in the measure of the target, in metres, and how far away it is
- `STEEL`: the first places are kept: two for the hot air that always stands above molten steel, two for the hot air that goes with a ball of fire
- `Warp.see`: how far away everything stands in the picture that was drawn last: the depth of its target. Without it hot air bends what stands in front of it too
- `Warp.hold`: hot air that goes along with something, written once per picture: place i of two. Without power it is gone
- `Warp.update`:
  - places: [{ at, size, power }, ...], what glows in the hall right now
  - the steel is cold or the hall is gone: its hot air goes with it

## src/fx/foresight.ts

- `createForesight`: Grok's glass and light. Both shaders are built in `warm`. Without Grok in the fight `update` returns at once. `FUSE_TIME` is the wait before the last blow of his super breaks, shared with `src/cinema/lesson.ts`.

## src/fx/foresight-glass.ts

- `TURN`: the mirror in the shards turns half a radian a second, so `uNow` starts again after one whole turn and nothing jumps. The shaking of shards and motes runs on a clock that never starts again.

## src/fx/foresight-bits.ts

- `Bits.step`: each shard meets the wall up to half a metre earlier than the next and bounces its own way, so that bursts in a corner do not pile up in one line.

## src/fx/foresight-well.ts

- `Well`: the black hole of EVENT HORIZON. Each pixel follows a ray bent by gravity through a tilted disc, so the far side of the disc arches over and under the black core. The quad always faces the camera and the tilt is relative to the eye, so every shot shows the same figure.
- `grains`: the noise of the disc is made once, in `warm`, together with the three shaders.
- `VEIL`: darkens the arena behind the fighters. `uStill` drained the colour of the hole too, and a depth stand-in left a visible disc. It stands just behind the fighting line so that machinery close behind the fighters darkens as well.
- `LENS_FRAG`: bends the background around the hole. The core and the inner disc are left out, or the warp would smear the hole itself.

## src/fx/foresight-horizon.ts

- `createHorizon`: the effects of EVENT HORIZON. The scene hands over the state of the hole in every picture. If none comes for half a second everything is cleared.
- `ORBIT`: shards and motes with this tag spiral into the hole on the plane of its disc.
- `hush`: during the close-up of the fist the hole and loose shards are hidden and a warm light stands behind the hand. `lit` gives Grok a fill and a rim light of his own in the wide shots.
- `warm`: the shaders stay out until they have been drawn once, 20 s at most.

## src/fx/blows.ts

- `hullOf`: Grok's recorded body is a machine. Blows on him throw more sparks and neither sweat nor blood, also at a knock-out, in its replay, when another Grok strikes him and in scenes, where blood becomes sparks. `wet` in src/cinema/finish_helpers.ts is false for him, so that THOUSAND CUTS, INTO THE GEARS and BONEBREAKER draw no blood from him either.
