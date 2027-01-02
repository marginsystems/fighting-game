# Notes on cinema

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/cinema/again.ts

- The last blow of a round once more. While the fight runs, the solved poses of the last seconds are kept. After a knock-out they run again in bullet time, seen from three other places: one from beside the one who strikes, one from the side of the one who takes it, and one from close to the floor where the body comes down. Which places these are, best_view.ts finds out for every blow. A shot that would show nothing well is left out. The rules wait meanwhile, and any two buttons skip it, like every scene.
- the fall. Its steps count from the moment the body meets the floor
- `KEEP`: steps that are kept, steps the beaten one lies on the ground before it starts, seconds the big word needs to come and go (ui/calls.ts), a view worth less than this is left out
- `CUTS`: from and to: steps before and after the blow. pace: how fast time runs [step, pace]. az, el: directions to try, degrees from the front toward the one who strikes and above, want: the one that suits the shot, cue: its sound (audio)
- `createAgain.slot`: a body that keeps its pictures itself (Dawn Mage, ranger/mageRig.ts) says how. The recorded ones are places and turns of all bones
- `createAgain.find`: the two pictures around a step, and how far between them
- `createAgain.on`: how far the shot is, 0 to 1
- `createAgain.record`: after a picture of the fight: what stands there now. df: steps since the last one. While both stand still in a blow, the one who is hit already gives way: a little time passes here too
- `createAgain.ask`: a round is over. m: the match, wanted: false when a finisher or nothing follows
- `createAgain.ready`: is it time? The beaten one has come down and lies there, and the word has been read. real: true seconds
- `createAgain.start`: all shots are chosen at once. One that would show nothing well is left out, as long as two others are there
- `createAgain.update`: c only now: the shot may have changed, and the blow belongs to the shots before the fall

## src/cinema/best_view.ts

- Finds the place from which a blow is seen best. The poses of both fighters are known for the whole shot, so the camera can look ahead: it tries a fan of directions, stands for each of them just as far away as both bodies need, and asks what it would see. Is the place of the blow open? Are the heads in front of everything? Does the one who is hit look this way? Do the two stand clear of each other? And two manners: it never leans over the barrier, and it does not look at somebody in a short skirt from behind or between the legs.
- `bodyOf`: one body out of a kept pose (again.ts), in the world: skull, where the face looks, and the limbs as thick lines
- `gap`: closest distance between the two pieces of line from a to b and from c to d
- `open`: 1: nothing stands between the lens and p, 0: it is hidden. The last piece before p does not count, that is the thing itself
- `fit`: stands in the direction `way` (from the bodies to the lens) as near as possible, so that all points [x, y, z, room] are in the picture. tv, th: half the height and width of the picture at 1 m
- `wayTo`: az: degrees from the front toward the one who strikes, el: degrees above. dir: +1 or -1, the way the blow drives the other one
- `rude`: how much a lens at E sees of what nobody wants to be shown from, 0 to 1: the back of the hips, or straight between two open legs
- `judge`: what a lens at E sees of these moments, 0 to 10. right: the direction that is right in its picture
- `bestView`:
  - moments: [{ t, a, b }], the bodies of the striking and of the struck one, t in steps from the blow. hit: where it lands. cut: { fov, az: [], el: [], want: [az, el] } cut.fall: the one who goes down fills the picture alone, the other one may stand behind. cut.mark: the step that counts, when it is not the blow. not: a direction the shot before used: this one has to look from somewhere else. Gives { eye(u), at(u), way, score }, u from 0 to 1 over the shot
  - whoever stands behind is in the picture or out of it, never half
  - a slow push toward the blow and a few degrees around it, so that the picture lives while time stands still
- `bestView.inside`: the lens stays inside the barriers at the sides: on them lie the hands of the crowd

## src/cinema/blade.ts

- her throwing blade: a dark forged body, two bright ground edges, a grip wound with cord, a ring at the end
- `look`: three pictures for all blades: colour, how rough, and the fine lines of the grinding stone. Along: from the grip to the tip. Up: from the ridge to the edge. It is painted while the game loads. What only depends on the column or the row is worked out once, and a scratch only visits the dots it can touch: the same bytes in a quarter of the time
- `leaf`: the leaf: ridge, shoulder and edge, on both faces and both sides
- `cord`: cord wound tightly round the grip
- `blade`: it lies along +x of the hand, out of the thumb side of the fist

## src/cinema/breaker.ts

- Mako's finisher BONEBREAKER. He throws the loser up like a sack, plucks them out of the air and breaks them over his knee: spine, ribs, arm, each in near standstill with a look inside. Then he hurls them across the hall onto the hot block of the drop hammer, and puts his boot on the release.
- `COLLAR`: where the hammer stands (src/stage/layout.json)
- `hammerOf`: the hammer of the hall, or our own where the hall has none
- `breaker`:
  - both hands under her ribs
  - he turns under her, arms open, all the time in the world
  - down on one knee, her back across the other
  - the arm
  - up with her
  - in front of the hammer, his back to us
  - the boot
  - it lands. He does not blink
  - across the hall, turning flat like a plate
  - she sees it
  - from above: she comes up into the lens, he waits below
  - under her, from the floor, both arms open
  - the whole hall: he, the hammer, and the way between them
  - boot, pedal, and what hangs over her
  - up at the steel
- `breaker.fix.grab`: thrown up
- `breaker.fix.knee`: out of the air, onto the knee
- `breaker.fix`:
  - head to his left, then in between the posts, feet first
  - over the hot block
- `breaker.fix.arm`: the arm: held at the wrist and under the elbow, then over the edge of his hand
- `breaker.bone`: what gives way: the look inside is there just before, the crack comes with the blow
- `breaker.crushed`: the ram is down. What stuck out at the sides jumps

## src/cinema/circle.ts

- A single continuous camera move for the five passes of Thousand Cuts. Only Foundry has room on the far side. Decide once, before staging the pair.
- `passes.t`: The five contact holds stop the action. Let the lens keep moving through them in real time, lifting over the rail to look down on the last pass.

## src/cinema/cuts.ts

- Sable's finisher THOUSAND CUTS. The rain stops in the air. She walks through the hanging drops round him, and where her blade passes a hair-thin line stays. She sheathes it; the click lets time go on, and every cut opens at once.
- `PLANES`: The planes of the cuts, all told on the frozen body: a joint and a place on it, and the way the plane looks. up: how much along the world, along: how much along the joint itself, side: toward the camera, x: to the right
- `STROKES`: her strokes: frames, hand, from one place on him to another, and which planes open there
- `cuts.planes`: the planes in the world, at the pose he is frozen in
- `cuts`:
  - she stands, the blade turns once in her hand and goes home
  - he sways back with open arms, and there he stays
  - her eyes over the blade while the rain comes to a stop
  - he hangs there with open arms, she comes past, the point runs along his ribs
  - from above: her circle round him, the drops like stars over wet steel
  - the last one, slow, across the throat. Both faces
  - the blade goes home. He is still standing, out of focus
  - she does not look back
- `cuts.each`: a line comes up behind the blade, thin and pale at first; the click opens them all
- `cuts.fix`: the point just touches where the arm is short
- `cuts.burst`: what the opened cuts throw: blood, or sparks and dust when blood is off

## src/cinema/dawn.ts

- The short stop at the start of Dawn Mage's super: the lens goes to her face, and the storm gathers between her hands under it.
- `flashMage`: the pose is the clip `flash` of her own rig (ranger/jumps.ts). charge: how far the storm has come when the cast begins, it grows on from there (src/view/world.ts)

## src/cinema/drops.ts

- Drops of rain big enough to see one by one. They fall, stop in the air, hang there like beads of glass, give way to whoever walks through them, and fall again.
- `Drops.constructor.m`: they write how far away they are: the lens has to know it, or it melts them into soft stars. They come after every other effect (the rain is 34), so they hide nothing. Once they fall they write none: the lens made pale sticks of them that covered what lay behind. Those right in front of the lens fade away then
- `Drops.start`: boxes: [[x0, x1], [y0, y1], [z0, z1], how many] in the world, where they hang when they stop
- `Drops.update`: freeze 0..1: 1 hangs. bodies: [[place, radius], ...] in the world that push the drops aside. t: real seconds
- `Drops.drop`: time runs again

## src/cinema/entrances.ts

- Entrances and win poses. Each shows one thing this fighter can do, once, and hands the picture back to the fight or holds it under the result. Only the one who acts moves.
- `FALL`: metres a frame, a frame
- `RIGHT`: names and numbers of the result stand on the left, so the winner stands on the right, whichever way they look (metres)
- `clang`: steel on steel: a fan of sparks to both sides
- `flying`: a thing in the air, told by the hand it leaves or falls into: at the moment it is caught nothing jumps
- `first`: whoever comes first is alone in the hall, the second one is awaited
- `CATCH`: SABLE. Her blade comes down out of the light, turning. She does not look up. She catches it in front of her eye, and then a boot stops a hand's width before the lens
- `enter_sable`:
  - the hand is shut, the eyes come up
  - the leg goes up once and stays there
  - the camera falls with the blade, out of the roof down to the one who waits below, and both stop before her face
  - the sole stops before the lens. Then the focus runs along the leg to her eyes
- `STEPS`: MAKO. Boots first, straight at the lens. Then steel on steel in front of his face
- `enter_mako`:
  - the arms go down and out, the whole hall hears him
  - the floor, and boots that shake it
  - near while he roars, then back until the whole man stands there
- `TOSS`: SABLE wins. She throws the blade into the roof, turns her back on the one on the floor and walks. It falls into her hand without a look
- `win_sable.FALLS`: where it falls into her hand, and where she holds it then: beside her face
- `win_sable`: she comes, the lens gives way before her face. Then it stands, and the blade is there
- `WIPE`: MAKO wins. He wipes his mouth, his fist goes into his palm, and behind him the great hammer falls in the same moment
- `PRESS`: frames from the word to the blow of the hammer
- `win_mako.eye`: the lens, he and the hammer nearly in one line: he stands right in the picture, the hammer left of him
- `win_mako`: up with it. Then he stands there and breathes
- `win_mako.fix`: the back of the hand goes across the mouth

## src/cinema/furnace.ts

- Mako's finisher FURNACE. The chain bites round an ankle and he walks to the fire without looking back. In they go; one hand comes out again, then his boot, then a ton of iron door. Somebody beats on the glass. Then the crane draws what is left out of the sand: a steel casting. He rings it like a bell, flicks it with one finger, and it bursts.
- `DECK`: the steel plate in front of the furnace of the hall
- `BEATS`: who beats where on the glass: frame, x, y, turn, which hand
- `furnace.Y`: places at the furnace: u to the right along the door, y up, v out into the hall
- `furnace.free`: the hall is not mirrored with the scene, so where the lens has room does not change with the side
- `furnace.RX`: the ankle: two turns of chain above the boot
- `furnace.links`: it is off his forearm while it swings
- `furnace`:
  - in front of the fire, seen from inside it
  - outside: whoever comes out again meets his boot
  - his ear at the door
  - the cast is drawn, he comes to look at his work
  - one finger
  - the ankle goes, the rest follows
  - dragged on their front, fingers in the floor
  - upside down before the fire
  - out again, over the sill
  - steel
  - the floor, ten fingers, and his back
  - out of the fire. The lens ducks when the body comes flying
  - from the free floor in front of the plate: his back, and the door that comes down before him
  - up out of the sand the lens goes up with the face and the hands
- `furnace.grade`: in both shots with the open oven, from inside (FIRE) and from the door (OUT), the lens is closed, or the bricks glare and the hall has no dark left. At 228 the door comes down and it opens in two steps, the second at GLASS
- `furnace.fix`:
  - face down, head to us, the ankle on the chain behind him; the hands hold on to the floor until the arm is out
  - on the plate. From the hard cut to the glass on only his head, shoulder and hand are in the picture, and they are as high as the glass
- `furnace.fix.hold`: past the lens, not into it
- `furnace.fix.h`: the casting hangs on its own wrists and turns a little with the rope
- `furnace.beats`: palms and a head behind the glass
- `furnace.knock`: where the knuckles land: on the raised arm of the casting

## src/cinema/furnace_grip.ts

- How the one who lifts and the one who is lifted touch in FURNACE. Everything follows from the frame alone, so a skipped or warmed scene shows the same picture. Before, the neck hung on the hand of `a_choke`, whose forearm stands upright over the elbow: the arm went 20 to 26 cm through the chest, the hands let go in one frame at 128, and the casting stood 3 to 10 cm in the floor.
- `dangle`: heels come up first, the toes leave the floor upward before the feet swing in under the hips. The knees stay a little bent and kick in turn, so that the floor shows under the feet
- `fit`: the hand cups the throat from the front, a little from the side, thumb up. Of several turns the one is taken that lets the palm lie closest while the wrist stays off the chest. A broad hand on a thin neck sits lower and further round
- `clutch`: each hand on its own side of the forearm, one at the wrist and one further down. They let go between 122 and 152 into the pose the casting keeps
- `staging`: worked out once for the pair. He lifts with the arm away from the camera (see furnace_mirror.ts), so that his chest and the hand on her throat are seen. Across all 24 pairs from both sides the forearm goes 1.8 cm into the chest at most and the feet hang 40 to 48 cm over the floor. She hangs where his arm is 90 % stretched and their legs stay 4 cm apart, feet 40 to 50 cm over the floor. Where his arm is too short for a tall one he stands straighter, lifts the shoulder and her knees bend
- `staging.choose`: the elbow points where the forearm stays furthest out of her chest. In the lift it must not swing half a turn on the way there, or it would flip to the other side. `way` keeps the direction of that swing for the whole lift (`Poser.glide`): near half a turn its sign changed from one frame to the next
- `staging.statue`: both soles flat. A tall casting crouches a little, so that the fist need not go steeply up

## src/cinema/furnace_body.ts

- `buildOf`: the outline of a body in slices of 15 mm about the neck, read once from its surface without hair. A body without a surface gets the sizes of apart.ts
- `throatOf`: the deepest place between chest and chin. It lies 5 to 10 cm in front of the joint of the neck

## src/cinema/furnace_beat.ts

- `heave`: how far up, 0 to 1. Slow at first, highest at 84, then it sags a little
- `knockAt`: draw: the wind-up. hit: six frames out, faster and faster, one frame on the face, then back. back: what swings on
- `rock`: radians the casting leans away after the knock, and its hum before it bursts

## src/cinema/furnace_acts.ts

- `trunk`: `v_strangle` was performed standing and sways 30 cm. Hung by the neck, the body keeps 15 % of that and the chin goes up to make room for the hand
- `mood`: in the lift she turns 18 degrees toward the camera and her face with her. Her struggle and her kicks (`kickAt`) never repeat exactly
- `daze`: before the grab her head hangs and her arms dangle
- `clench`: the free arm of the one who lifts is a fist at the hip

## src/cinema/furnace_mirror.ts

- `otherSide`: the right arm of `a_choke` is the one next to the camera and hid the grip. The lift is played with mirrored takes, solved in the mirror and mirrored back, so the far arm lifts and both fighters keep their sides of the screen. Bones without a partner on the other side, such as a weapon, keep their own turn against their parent.

## src/cinema/gears.ts

- Sable's finisher INTO THE GEARS. She looks at the loser, looks at the wheels behind them, and has an idea. One kick carries them over the rail and across the hall, onto the place where the two wheels meet. The teeth take a leg, pull, slow down and jam. For a moment there is hope. Then she snaps her fingers, and the machine wins, one tooth at a time. She does not turn round for the boot.
- `BIG`: the wheels in the world: the middle of the big one, its size, the place on top where they bite when they run backwards, and where the scene stands so that the loser flies straight at it
- `gears.H`: the leg on the side of the big wheel is the one that is caught
- `gears.deep`: how deep the leg is between the teeth. First as fast as the wheels turn, at the end tooth by tooth
- `gears`:
  - three long steps straight at the lens, and off the floor
  - her back to the wheels. She listens
  - folded round the boot, then the hall goes past
  - both hands at the thigh: out of there
  - her face, and behind it, out of focus, what she looks at
  - low behind her: she runs, he stands before the wheels that turn
  - the kick, the rail, the hall, the wheels, in one
  - on a tooth of the big wheel, down toward the bite
  - stuck
  - hope is a matter of three seconds
  - she comes to us, the camera gives way, and there is room beside her for what still falls out
- `gears.each`:
  - while they fly the air gets clear: in the lit dust at the wheels they would fade
  - toss() wants a place in the world, like where() gives it, and not one of the scene
- `gears.fix.push`: the free foot against the small wheel, a hand on the teeth, later both hands at the leg
- `gears.shower`: what the teeth throw: sparks, and what they get out of the loser

## src/cinema/scene.ts and src/cinema/runner.ts

The scene holds both actors through the final cut, even after the world reverses the fighters. The runner owns installation and temporary effects. The outside match clock still controls when an event lands. Recorded poses and joint rotations use different track formats.

## src/cinema/index.ts

- The director of the cut scenes: supers, throws, entrances, win poses, finishers. It plays both bodies, lets them touch, cuts from shot to shot, bends time, and gives the picture back. It reads the match and never changes it.
- `read`: a value from a list of [frame, value] keys, straight between them. 'cut' as third entry jumps
- `quietFx`: the effects of a scene that nobody sees, because it is skipped or drawn before the first fight: whatever it asks for does nothing. Only the rain listens, its mood stays
- `createCinema`: list, flashes and table follow `world.mocap` dynamically unless explicitly overridden, so switching between Dawn Mage and recorded fighters updates scene selection without restarting. `cinema.scenes()` reflects `choices()` for the active cast and arena.

### The look of the picture. What the last step had before is kept and comes back

- `createCinema.ink`: one pure black and white picture: bodies as cut-outs, the hall gone
- `createCinema.lens`:
  - the lens: near things have a shallow focus. view: what a shot asks for, in the world; none: the scene is over
  - the fight keeps the lens it had: after a scene the values glide back and are then left alone
- `createCinema.cut`: the picture itself is cut in two along a line through a place: slide and gap in picture heights, light of the edge

### Start and end

- `createCinema.available`:
  - Flow keeps the same finisher buttons and tape. Returning false leaves the fall to the arena camera, without building a machine on the lane.
  - his free-cast victory drops the hammer too
  - The recorded win poses hide the loser after a finisher. A fighter who fell in the arena should still be there in the victory shot.
- `createCinema.begin`:
  - a name nobody knows leaves the running scene alone
  - A finisher can now target either player, including a second copy of the same fighter. Its cut meshes belong to one particular skeleton.
  - the rules end a scene inside the walls: the whole scene moves over at its first cut, or glides while nobody stands
  - a scene of its own starts from any distance; at its first cut both stand where the scene wants them, with room for everything it needs. Recorded scenes know both places from the start
- `createCinema.begin.hit`: z too: at the furnace or the wheels the dust falls and the water jumps there, not in the ring
- `createCinema.finish.was`: what choose.ts takes for the state before
- `createCinema.opener`: The blow that opens a super. The rules stand still for a moment while the scene waits at its first step, and in that moment one sees it land: still in the picture of the fight, the limb lies on the head of the rival and he gives way. Then comes the cut. clip, step: the attack and where in it the reach is longest, limb: what lands, from: the side of the head it comes from, far: metres from the middle of the head to that joint, lift: how much higher or lower than performed a body in the air may fly, yields: how far he gives way (a head that goes down leaves a fist behind)
- `createCinema.opener.spot`: where the sparks fly: at his head as it was drawn last, on the side the blow comes from
- `createCinema.opener.over.d`: he comes from where he was drawn last and closes in on the head, which moves. He never steps back for it

### The camera of the scene, asked for by the director once both bodies stand

- `createCinema.look`:
  - no room beside them: the lens goes round them toward the front and keeps its distance
  - in entrances, win poses and finishers only the shots marked 'both' make room for two on an upright screen: a near picture stays near
- `createCinema.film`: the light of a film: a lamp beside and above the camera, always as strong on what the shot looks at
- `createCinema.overs.o`: by: who carries it out
- `createCinema.move`:
  - the clock of the scene has moved on: places, cues, and what the scene does in every picture
  - to one of the machines of the hall, at a hard cut
- `createCinema.ended`:
  - what the bodies do right after a scene: they melt out of it, and who was left on the floor goes on lying the way the scene laid them down
  - a take with keys behind the end of the scene comes to rest on the floor
- `createCinema.leap`: skipped: the scene runs to its last picture within one step, both bodies with it, so that everything that should have happened has happened. Nothing of it is heard, no sparks fly
- `createCinema.play`: finishers, entrances and win poses. The promise is kept when the scene is over or skipped; the last picture then stays until stop()
- `createCinema.blot`: the black picture of a super for one drawing, for whoever wants it ready before (view/dress.ts)
- `createCinema.warm`: every scene once, a few of its pictures, drawn small and unseen, with everything its cues bring in: pieces, castings, machines. draw(share) draws one of them only: these and no others, when an arena comes in which they can be played for the first time
- `createCinema.settle`: another arena comes: whatever still glides back is at home at once, so what its lens and its colours were is not taken for those of the next one
- `createCinema.update`:
  - dt: slowed seconds, real: true seconds, m: the match, a: how far between two of its steps
  - in this very picture: one without it shows the first step of a clip nobody is in
- `createCinema.update.from`: A dash can cross the whole target in one picture. Land on the contact frame before firing its cues and keep the pose there while the camera moves on.
- `createCinema.flashing`: the short stop when a super starts: the rules stand still, the fighter draws breath
- `createCinema`: for tools that look at a scene picture by picture
- `createCinema.struck`: the last blow, for a counter that is worth a look

### What the match tells. A scene knows where a blow really lands, so it corrects the place before effects and sound hear of it

- `createCinema`:
  - a throw torn loose: the scene stops at once
  - the match says so right after the blow
  - the rival moves on meanwhile: the lens gives way, and never comes back
- `createCinema.h`: Dawn Mage keeps her own body in the ring, so each of the two draws breath the way that body does
- `createCinema.foe`: the arms of a rival close by would hide the face: the lens stays on this side of them and goes round toward the front, as far from the face as before. Where they reach past a face as low as they are, it looks from above

## src/cinema/lastlight.ts

- Sable's super, LAST LIGHT: a storm of kicks and blades that ends with one single quiet cut. Blows land on the frames in sim/moves.ts.

### The breath before it: she draws the blade up past her eyes

- `lastlight.D`: where he stands for the storm
- `lastlight`:
  - the kick carries her round; the right blade comes down out of the turn
  - past him on the camera side, the left blade opens his flank; round his back; a heel into the back of the knee
  - the quiet: she steps back, hand on the last blade
  - the cut
  - the knee gives way
  - the quiet cut: the hardest blow is silent when it lands. Its full effect, 'crush', comes with the wound that opens at 205.5 (see cues)
- `lastlight.blows`: blades cut without a burst. Where a body is thrown about at that moment the place is written down, the bones are one step behind
- `lastlight.fix.ache`: and one holds the open flank

## src/cinema/machines.ts

- The machines the finishers need: a drop hammer with its pedal, a round window for a furnace door, a crane hook with a mould. Built from code at true size, shown only while a scene uses them. All of them stand in scene space inside one group, so a mirrored scene has mirrored machines.
- `iron`: worked iron: cast skin, rubbed edges, oil and rust. heat: 0 cold, 1 white hot. cast: how rough the skin of the casting is
- `Pedal`: a foot pedal on a plate, with the rod that runs away to the machine. foot: 0 up, 1 down
- `Hammer`: the drop hammer: a ram between two posts over an anvil. top: how high the ram hangs over the anvil
- `Hammer.update.stop`: how high something keeps the ram
- `glass`: thick glass with the fire behind it, and the shadow of whoever beats on it. uHand: x, y, turn, how close; uHead: x, y, -, how close
- `Porthole`: a round window for a furnace door: iron ring, bolts, glass. It looks along +z
- `clearing`: The workers who stand between the camera and a machine are not there while a scene needs the view: switched at a hard cut only. Gives back what brings them back
- `stand`: shows machines while a scene runs: stand in the scene, mirrored with it

## src/cinema/pieces.ts

- A body that comes apart: hair-thin cuts on the skin, then the same body in pieces that slide, topple, roll and lie still. The same body can also be cast in steel. One extra drawing per mesh of the body: every piece is a copy of it that shows only its own cell. All cells are told in the rest pose, arms out to the sides.
- `REST`: where the joints of a body are when it rests: read from the body itself. The numbers stand in for a body that is not drawn, as in a test
- `plan`: the cuts: [name, signed distance to the cut as GLSL of p, where it counts as GLSL]. The first ones part the body, the rest are only skin deep
- `plan.armsR`: the planes of the arms go on for ever: only what lies above the hips can be an arm, or a left boot flies off with the left arm
- `plan.skin`: skin deep: a place, a direction the plane looks to, and how far the cut reaches
- `CELLS`: which piece a place belongs to
- `FORM`: four points that stand for a piece: [bone, offset] along it, then across it, and how thick it is
- `worn`: cloth and leather. In the casting they are dark, rough iron and the skin is bright steel, so that a figure of steel is always seen to be dressed
- `Pieces.constructor`: body: world.cast[i].body, scene: only to know the rig later
- `Pieces.constructor.sets`: they stand beside the body, not in it, so that the motion blur of the body does not count them
- `Pieces.made`: flesh: the fighter's own skin and clothes. steel: the same body as a casting. Each set is made when it is first needed
- `Pieces.dress`: the same mesh drawn once per piece. own: the uniforms of the fighter's own program, if it has one
- `Pieces.dress.pic`: the shared program of the fighters keeps its pictures in its own uniforms
- `Pieces.fighter`:
  - the program the fighter is drawn with, cut into our cells: same skin, wounds, clothes and light
  - single hairs look the same on the body and on its pieces
- `Pieces.lineOver`: the cuts lie on the skin as their own thin layer, so they work on any body
- `Pieces.lineOver.wet`: steel cracks dark and does not bleed
- `Pieces.cut`: a cut by name: how clear the line is, how far it gapes. grow: [side, limit], the line is drawn from that side up to a place across the body
- `Pieces.show`: our copies take the place of the body
- `Pieces.edge`: everything beyond a plane is gone: normal and distance in the world
- `Pieces`: From now on the body is in pieces. The pose must stand still from here on: call still() after every pose. push: (name, place in the world) => speed in m/s, spin: how wild they turn
- `Pieces.hide`: pieces that nobody sees any more
- `Pieces.step`: floor and falling. hold: names that stay where they are for now
- `Pieces.toss`: one piece is somewhere else now (world), and flies on from there
- `Pieces.where`: where a piece is, in the world
- `Pieces.off`: the whole body again
- `kept`: one set of pieces per body, made when first needed and kept

## src/cinema/props.ts

- Things the scenes bring along: his chain and the thin glowing line of a cut. Made once, shown when needed. Her blades have a file of their own
- `inHand`: put a thing into a fist. It becomes part of the body, so mirroring takes care of itself
- `Chain`: a chain of real links: a rope that swings, falls on the floor and pulls tight between two hands. Lives in the world
- `Chain.lay`: lay it out straight from a to b, at rest
- `Chain.along`: the links lie along a curve: fn(s) gives the place s metres from the hand, long: how much of the chain is out. What came before stays known, so that letting go (update without pins) carries the swing on
- `Chain.update`: one step. pins: [[link 0..1, place], ...] in the world. long: length of the whole chain that is out, in metres
- `Seam`: the line of a cut: hair-thin and dark, its wet edge catches a little light. It lives in the body, so it moves with every breath
- `Seam.on`: k: how clear, go: how much of it is drawn (0..1), open: how far it gapes

## src/cinema/recorded.ts

- The scenes of the recorded fighters: throws, supers, finishers, entrances and win poses, all built from takes that two people performed together.
- `OWNER`: who plays which scene

## src/cinema/recorded_finish.ts

The registry points at `recorded_cuts.ts`, `recorded_gears.ts`, `recorded_furnace.ts` and `recorded_breaker.ts`. Keep the effects test in step with this list.

- The four finishers with recorded takes. They use the machines that stand in the hall: C(x, y, z) is a true place in the world, everything else is seen from the one who acts. Each starts with a hard cut to a face; the last picture stays until the result is over.
- `ROOM`: the hall lies lower than the ring
- `CUT`: seen from the one who acts, so everything is mirrored when they stand on the other side. Where to cut a standing body: neck, across the chest, the belt, between the legs, both thighs
- `high`: the last picture stays behind the result. On an upright screen the words stand below, so the camera shows winner and loser in the upper half
- `cuts`:
  - THOUSAND CUTS. The rain stops in the air. She runs past him again and again, the blade in his body each time, and he does not know it yet. She lands and stays low, one line after another lights up. She shuts her eyes, behind her he comes apart, and only when he lies there does she rise
  - her face, and behind it he stands. The lens goes from her to him just before he opens, then the camera itself goes, past her, and sees him fall
  - Leave room for the fist inside the letterbox, then move in as the bars clear.
- `cuts.DASH`: from, to, which way she runs, the take, which cut, how long the picture stands still. She runs along the line of sight, so that he stands beside her and not behind her
- `cuts.tip`: where the point of the blade is when she is `m` metres past him. It stays in the cut; the one between the legs comes from below
- `cuts.fist`: the hand that points a blade along b while the palm looks to p (the blade leans by half a radian in the fist)
- `cuts.pace`: every strike stands still for a moment, then they fall with their weight
- `cuts.fix`: every cut pushes him a little further, and there he stays
- `cuts.each`: blood off: dark inside, no flesh
- `cuts.since`: the look goes ahead, so she is gone before the camera is there, and sinks with what falls
- `gears`:
  - INTO THE GEARS. A kick carries him over the heads of the workers into the turning wheels. They jam, strain, and win
  - from the side she turns her face to, so that the leg is seen from the hip to the foot, and round toward her back until the wheels come into the picture
  - after the legs, down to the floor
- `gears.back`: a place behind her as she kicks, turned toward the side of her face
- `gears.lift`: the teeth have his arm, and he hangs from it. They pull him up by it, first in jerks, then for good
- `gears.fix`: he folds round the foot and flies hips first, hands and feet still where the kick was
- `gears.fix.k`: caught by the left arm, the right hand tears at it, the legs kick
- `gears.each`: right at the wheels the air is clear, or he would hang there like a ghost
- `furnace`: FURNACE. He lifts her by the throat into the falling steel. What he sets down is a casting; he knocks on it once
- `furnace.fix`: both bodies are posed by furnace_grip.ts. She hangs 12 cm in front of the middle of the stream: the rim of the mould below is 0.72 m high and 0.66 m wide, so her legs would sink deeper into it any further in
- `furnace.shots`: the lift is framed from just over the floor to over her head, inside the black bars, so that her feet are seen leaving the floor. The camera holds at the grab and then closes in on the span from her soles to her crown
- `furnace.each`: after the knock the whole casting rocks about its feet. Its pieces move as one, so that the cuts stay where they are on it
- `furnace.each.U`: tongues of steel run ahead of the front, what is under them still burns
- `furnace.each`: whole until the new pose stands, then ready to break
- `furnace.each.warm`: what glows like this lights whoever stands next to it
- `furnace.grade`: An arm's length from the stream it is many times brighter than in the ring. The lens closes there, or the steel goes white and the hall behind it milky
- `breaker`:
  - BONEBREAKER. Two blows with a look inside. The second one, an uppercut, sends her over the rope onto the anvil of the drop hammer, and his boot shakes the latch loose
  - from under his arm: the fist drives into the jaw
  - on the line of her flight: she goes away from us, over the rope, to the hammer that waits
  - what hung over the edge comes down in front of us
- `breaker.slim`: 1 on an upright screen
- `breaker.FRONT`: the front of the ram
- `breaker.U`: both are turned so that the blow drives her toward the hammer
- `breaker.fix.at`: she turns in the air and comes down on her back, head and arms toward us
- `breaker.fix`: her arms hang over the edge of the anvil
- `breaker.each`:
  - what lies under the ram is gone, what hangs over the edge falls to the floor
  - it runs out from under the ram

## src/cinema/recorded_mako.ts

- Mako's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
- `knee`: in the recording his knee passes beside her. Here it drives into her belly and the shin folds under it. k: how much
- `BACK`: she stands a little further away for it, and is pushed back by it
- `throwMako`: ducks under her arm, whips her over by the wrist and drives her into the floor
- `throwMako.fix`: both his hands stay on her wrist until she has gone over
- `steelmill`:
  - the hook that started it swings through, hook to the body, knee: she folds over it, and the uppercut lifts her off her feet. The last hit is the floor
  - the angles come from the camera that looks for the blow (best_view.ts), see recorded_sable.ts
  - she goes up and away over the wet floor
  - from beside his leg: head and shoulders meet the floor, then back to the view of the fight
- `steelmill.U`: she stands NEAR metres closer than in the recording, so that his arm stays bent, and is carried FAR metres further. Both end in the line of the fight
- `steelmill.hurt`: see recorded_sable.ts: the feet stay
- `steelmill.blows`: the last one is the floor under her back
- `steelmill.fix`: still folded from the knee when the fist comes up under the chin

## src/cinema/recorded_pieces.ts

- A body that comes apart: copies of the drawn body, each cut by planes, each falling by itself. The same copies can be a casting of steel. The text of the cuts sleeps in every program of the fighter (src/fighter/shared/cuts.ts), so a piece is drawn like the whole body and needs no program of its own.
- `open`: Both sides of a wall are drawn. three.js would write that into the text and build the program again, so the material stays as one-sided as the body's, and the driver is told right before the mesh is drawn, past three.js
- `BONE`: how thick a bone is, by the joint it starts from (metres)

### A casting: the cuts of shared/cuts.ts on a plain material, and what steel adds to them

- `heatOf`: steel by its heat: 0 cold, .3 dull red, .6 orange, .85 yellow, 1 as it leaves the ladle
- `plates`: plates of a skin that cracks: distance to the next crack, in plates
- `CAST`: raw cast steel: grey-black scale in plates, sand and pits of the mould. It ran down over the body and set there, so it is thicker than skin and hangs in ridges
- `Pieces.constructor`:
  - h: one of world.cast. steel: a casting instead of the real surfaces
  - some bodies are drawn in centimetres
- `Pieces.constructor.u`: edge: how bright a line is, how wide (metres), how much the inside glows, how hot. heat: 0 cold to 1 liquid, seconds it has been running down, the height it has reached (metres), size of the drawing soak: colour and amount of what runs out beside a cut (0: none, and no flesh inside). rag: how far an edge is torn (metres), how fine
- `Pieces.make.full`: a suit all around, nothing hangs open
- `Pieces.make`: the same planes cut its shadow in the hall, and only there three.js does it
- `Pieces.cut`: where the cuts are. planes: [[place, normal], ...] in the world, parts: for every piece its cuts as [plane, side 1 | -1] The pieces stay where the body stands until push()
- `Pieces.marrow`: where the bones of the body go through the cuts of a piece: the three thickest for each
- `Pieces.slide`: a cut that moves on, while nothing has fallen yet. The bones come through it somewhere else then
- `Pieces.lines`: which lines are seen: amount for every plane
- `Pieces.follow`: follows the body while it still moves as one, and its bones go through the cuts wherever they are by now
- `Pieces.push`: let go. fn(piece number, middle [x, y, z]) gives [speed, spin]
- `Pieces.update.floor`: height under a place
- `clearing`: nobody stands between the camera and a machine: workers in this box are away while the scene looks there. Gives back what brings them home

## src/cinema/recorded_pose.ts

- Entrances and win poses with recorded takes. Only the one who acts moves, the other one stands or lies where the rules have them.
- `alone`: in an entrance the other one is not there yet
- `gone`: after a finisher nothing of the loser is left that could lie on the floor in one piece
- `enter_sable`: Sable drops from the crane rail, lands low, rises and looks up. Seen from the side and from chest height, never from the floor
- `enter_mako`: Mako comes out of the steam and beats his chest
- `RIGHT`: the last picture of a win stays behind the result: the names and numbers stand on the left, so the winner stands on the right, whichever way they look (metres). On an upright screen they stand below, so the winner stands in the middle, with the head in the upper half
- `win_sable`: She lowers her head to the one on the floor. The near picture begins when she looks up again
- `win_mako`: Both fists up, the hall goes mad

## src/cinema/recorded_sable.ts

- Sable's scenes with recorded takes. Frames are steps of the rules, pictures belong to the take (30 a second).
- `throwSable`:
  - under him, over the shoulder and down on his back
  - she comes up under him with her face to the lens
  - he comes down right in front of it, she stands over him
- `throwSable.level`: she turns to him again before the fight goes on
- `lastlight`:
  - kicks from every side, then she is on his back
  - the angles come from the camera that looks for the blow (best_view.ts): each one shows where it lands, and each looks from somewhere else than the one before
  - she comes spinning into the picture. The heel lands on the far side of his head: only from above is it seen
- `lastlight.hurt`: all hurt takes begin in one stance. Placed by it and not by the hips, his feet stay where they are when one goes over into the next
- `lastlight.from`: the rules lay the loser down where a tall man falls. A smaller one gets there while she falls, so that nobody is moved when the fight takes over
- `lastlight.a`: every kick is at its longest in the step of its blow, and he moves only when it arrives. A new take begins at a cut, so that no foot slides from one to the other

## src/cinema/shots.ts

- Small tools for the camera of a scene. Places are in scene space.
- `broad`: how wide the picture is: 0 on an upright screen, 1 on a wide one. A winner stands beside the result where there is room for both, and in the middle where there is not
- `upright`:
  - on an upright screen: who stands in the wide picture stands in this one too. The camera turns to the middle between them, opens up and steps back, no more than it needs, and it stays over the floor. v: the view, changed in place. spots: places of the bodies, room: how far it may go to the side, was: what it did a picture ago, null after a cut
  - a camera that looks up goes down as it steps back
- `go`: from one picture to another while w goes 0..1
- `orbit`: round a place: turn 0 looks along -z from the camera side, 90 stands beyond the opponent and looks back
- `follow`: a place that is followed softly: keeps its own memory per shot
- `flow`: one long shot through several cameras: [[frame, cam], ...]

## src/cinema/steelmill.ts

- Mako's super, STEEL MILL: the chain, the ram, the lift, and the floor breaks. Blows land on the frames in sim/moves.ts.

### The breath before it: the chain creaks tight round the fist

- `steelmill.RX`: the chain round her: two turns from the camera side round the back
- `steelmill.links`:
  - where the links are: swung in a circle, then thrown, then tight, then slack
  - it is off his forearm while it swings
- `steelmill.links.out1`: it runs back, down and over
- `steelmill`:
  - the fist drops the chain and winds it up
  - out of the air, by the throat
  - both hands drive her into the floor in front of him
  - the floor throws her back up
- `steelmill.up`: he turns under her and lifts her over his head
- `steelmill.blows`: bones are one step behind, so where a body flies the place is written down
- `steelmill.fix`: a hard shove against both shoulders
- `steelmill.fix.held`: by the throat: she hangs on his hand and claws at the wrist
- `steelmill.fix.up`: over his head and down into the floor

## src/cinema/takes.ts

- The way of one body through a scene, told with recorded takes: which take, which of its pictures on which frame, and where in the scene. Scene space: x toward the opponent, y up, z toward the camera. Both bodies stand in it the same way round, so takes recorded by two people fit together.
- `travel`: how far a take walks between two of its pictures when it starts at a heading
- `pair`: Two takes recorded together. fit: [x, z, heading], how the second one stood seen from the first in picture 0 (found with dev/lab.html). A name that ends with ~ plays both takes in a mirror: who turned the back to the camera now shows the front, and all ways over the floor stay as long as they were. from: the picture the scene enters with, at: [x, z] where the hips of the first one are then, aim: the picture in which both stand in one line with the camera plane, turn: more turn
- `pair.level`: the fight goes on in one line: between two frames the pair turns as a whole, so that in picture `last` both are at z 0. side -1: the other one ends up behind, more: how much further away the scene carries that one. Gives what the scene needs (level) and where both end (own, gap: write them into the table of the rules)
- `TakeTrack.constructor`: list: [frame, { take, keys: [[frame, picture], ...], at: [x, z, heading] | 'on', turn, melt, how, y }] at: where the hips are in the first picture of the piece. Heading 0 as recorded (looking along +x), 90 into the camera, 180 back. 'on': goes on where the body is, turned by `turn` way(frame): more travel [x, z, turn] on top level: turns and shifts the whole way, for both bodies alike (see pair) planted: a foot that stands keeps its place, also where one take goes over into the next (anim/mocap/feet.ts)

## src/cinema/throws.ts

- The two throws. Short, in one flowing picture that starts and ends on the fight camera. Blows land on the frames in sim/moves.ts.
- `flow`: one camera move through several pictures: [[frame, cam], ...]
- `throwSable`:
  - Sable: his head onto her knee, then up his chest and off his chin
  - left foot on his thigh, right one under the chin
- `throwMako`:
  - Mako: up over his head, and down across his knee
  - down on one knee, the other thigh is the anvil

## src/cinema/touch.ts

- Two bodies that really touch. Works on the solved bones of a rig, after the poses and before the bodies are drawn: put a hand on a throat, a foot on a chest, hang a body on a hook. All places are in scene space (see track.ts).
- `qarc`: the shortest turn from one direction to another
- `Touch.constructor`: h: one of world.cast, x: where the scene starts in the world, face: which way it runs, m: 1 the attacker, -1 the other one
- `Touch.way`: a direction, there and back
- `Touch.carry`: a bone and everything that hangs on it goes to a new place and turn (own space)
- `Touch.swing`: the whole body turns round a place. axis and angle as seen in the scene
- `Touch.hang`: hang the body so that a place on a bone is exactly there. k: how much (0..1)
- `Touch.span`: carried by two hands: the first place lies in the first hand, then the body turns about it until the second place points at the second hand. one, two: [bone, offset, place]. The turn stays in the plane of the picture unless `free`
- `Touch.two`: two bones that reach for a place: arm or leg. The joint between keeps its side, unless `pole` says where it should point
- `Touch.hand`: hand('R', place, { k, off, pole, turn }): the middle of the palm goes to a place. off: a place in the hand to use instead. dir: where the fingers point, palm: where the palm looks (scene directions). lean: how far the upper body may help (degrees) when the arm alone is too short
- `Touch.lean`: the upper body goes after a place (of the wrist) that is further away than the arm is long
- `Touch.grip`: the turn of a hand whose fingers point along dir and whose palm looks along palm. The palm of the right hand looks along its own -z
- `Touch.foot`: the sole (or the ankle) goes to a place. dir: where the toes point
- `Touch.look`: the head turns to a place. At most `most` degrees from where the pose had it
- `Poser`: the same work on a recorded body, by the numbers of its joints and in its own space. Limbs and feet count 0 left, 1 right
- `sketch`: the pose a plan of takes will have at a frame, without touching the body that plays. Feet on the floor
- `soften`: a limb eases into its last stretch, so that the elbow or knee does not snap
- `Poser.reach`: twist: how much of the turn of the hand the forearm takes. Near half a turn it lets go, or the forearm would flip
- `Poser.glide`: from where the take has the limb to a place. The elbow swings round the limb, and `arc` bows the way
- `Poser.blend`: the same, mixed joint by joint
- `Poser.curl`: fingers between open (0) and the fist of grip.ts (1)
- `Poser.stand`: both feet held where `stance` found them. The hips come down as far as the legs need

## src/cinema/track.ts

- Tracks: the moves of one body through a whole scene, as keys on frames like in src/anim, but placed in the space of the scene. Scene space: x counts from where the attacker stood, toward the opponent; y up; z toward the camera. The scene is mirrored as a whole, never the keys.
- `LATE`: how much later a loose part follows the hips, in frames
- `AIR`: one deep breath: the chest rises, the shoulders with it, the head stays level
- `place`: Put a pose on a place: go = [x, z, heading]. Heading 0 looks at the other one, 90 into the camera, 180 away. m: 1 for the attacker, -1 for the other one, whose own space runs the other way
- `Track.constructor`: keys: [frame, { go: [x, z, heading], from, ...pose }, ease]. ease 'flow' runs through a key without stopping, 'cut' stands there at once: only at a hard cut of the camera. loose: frames that head, arms and hands follow behind the hips. jolts: [[frame, { channel: size }, waves a second, how fast it dies], ...] breath: a body that stays in the picture after its last key goes on breathing, this deep
- `Track.steps`: A planted foot never slides. When it stands somewhere else in the next key it is lifted, carried over and put down, one foot after the other, the one that is behind first. Only a body that is struck ('snap') may skid
- `walk`: Steps along a path, as keys. path(k) gives [x, z] for 0..1, from and to are frames, step the length of one step. pose(p, foot, k) gives the body for the phase p of a step (0 contact, .5 passing). mid: the body stays between its feet, for long steps. Returns the keys
- `curve`: a smooth way through places [x, z], walked at even speed: k 0..1 gives the place

## src/cinema/lesson.ts

- `Lesson`: camera, grade, slow motion and x-ray for Grok's catches and his super, which runs live in the fight. It takes the camera only when nobody else films and the player allows camera moves.
- `Lesson.burst`: the last blow of the super breaks 0.35 s after it lands, together with `FUSE_TIME` in `src/fx/foresight.ts`. It has no cut across the whole picture: short wedges along the same angle in `src/fx/foresight-super.ts` took its place.
- `Lesson.struck`: no ink frame against Dawn Mage. Her materials are never prepared for it and would be built in the middle of the fight.

## src/cinema/recorded_grok.ts

- `enter_grok`: orders for afterimages go through `src/view/staging.ts` to `Seeing`, which owns them. Both scenes keep the feet planted. The entrance is laid out backwards from the stance of the fight: `KICK` holds where the feet of `g_spinkick` stand at its start and end, so the kick lands exactly where the fight begins and nobody slides afterwards.

## src/cinema/recorded_crown.ts

- `crown`: Grok's victory since he is a machine. He lifts a small black hole over his palm and crushes it in his fist. `g_k_crown` joins two clips generated with NVIDIA Kimodo, with the chest opened toward the hand and the hand kept at shoulder height so that the hole stays clear of the head. A pack without that take plays the earlier victory.
- `enter_grok`: orders for afterimages go through `src/view/staging.ts` to `Seeing`, which owns them.

## src/cinema/recorded_horizon.ts

- `horizon`: EVENT HORIZON, Grok's own finisher. It plays on the fighting floor near the middle of the arena and needs no machine, so it works in every arena and from either corner. Grok never touches the loser: only his doubles strike, so no limb of his can pass through the other body.
- `fx`: `quietFx` replaces every effect while a scene is rehearsed or skipped, so each call on `foresight.horizon` is optional.
- `own`: a pack without the `g_rite_*` takes falls back to Grok's stance and idle.
- `OWNER`: `horizon` belongs to `grok` and not to his style `mako`, so `available` asks for his recorded body and `warm` rehearses it from his side.

## src/cinema/against_mage.ts

- `facesMage`: Dawn Mage moves on a rig of her own, so scenes for two are off while she is in the ring. EVENT HORIZON is the exception, because in it nobody touches the loser. It asks for the recorded Grok and for her, on either side.
- `allowed`: `win_grok` only after EVENT HORIZON, where she is gone. After any other end she lies in the ring and the plain win shot stays.
- `standIn`: what a scene may ask of her body. Faces, muscles and the look inside belong to the other bodies and are left out.

## src/cinema/horizon_mage.ts

- `mageTrack`: her part of EVENT HORIZON in keys of her own rig: dazed on the floor, pulled up with the arms wide, then her own reactions from `ranger/reactions.ts`, one for each of the six blows. Place, lean, legs and arms in the air come from `horizon_beats.ts`, the same for everybody.
- `mageTurn`: she turns as a whole between the third and the fourth blow. `open` keeps her chest 30 degrees toward the camera while she is struck from the front or from behind.
- `horizon` starts with `anim.cut()` for her: the boxer in `ranger/ranger.ts` melts out of her stance over 11 steps and would slide her 2.8 m across the floor.

## src/cinema/horizon_beats.ts

- `BEATS`: six blows of Grok's doubles, each with the reaction of the loser and a short freeze. Times are in steps of the scene, `hit` is the step of the clip on which the blow lands.
- `BEATS` reactions: each one snaps to its peak and eases back to its first picture before the next blow, so every blow meets an upright body. Played on, `hit_stomach` and `hit_head_r3` folded the head down onto the next double.
- `facing`: the loser turns once, between the third and the fourth blow, to meet the doubles that come from behind. `turned` takes out the 36 degrees the reaction takes stand sideways and opens the chest a little to the camera.
- `struggle`, `dangle`: the legs kick while the loser hangs and fall loose once the blows begin.
- `spread`: the arms leave the guard, so that the blows reach the body and not the forearms.
- `reel`: bends spine and neck away from each blow.
