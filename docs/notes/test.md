# Notes on test

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## test/ahead.test.ts

- Shaders in turns and by their text.
- `until`: waits for what happens, however busy the machine is
- `c`:
  - during the start all at once
  - as strict as a browser
- `over`: no fixed times: a busy machine is slow

## test/ai.test.ts

- The computer opponent: the same seed gives the same fight, it never sees sooner than a person, better levels win, no trick beats it for ever.
- two steps less at most: nobody reacts equally fast every time. A blow that lands is felt at once, that is no matter of seeing
- the other one walks to and fro, so that every step looks different, then starts a move on the spot: in one world the one they have shown ten times, in the other a grab. Both look the same until the move itself was seen. A blade that hits is felt at once
- `STEPS`: each level against the one below it, 160 fights each: two that are 70 to 30 scatter by 3.6 percent
- `keys`: the other one walks in and never stops pressing
- `PRESS`: two worlds are the same until something happens in one of them: the computer must go on alike for its whole reaction time. special: the other one uses a move from afar (Sable's flying blade, Mako's blow into the floor); a run would be seen by the place alone. grab: they reach out with G. blade: a blade is simply in the air, with nothing to see before it. often: S again, after it has met it ten times
- `TRICKS`: people who found one thing that works and do nothing else. f, b: toward and away

## test/arenas.test.ts

- Another arena without a new start: who may wish for one, when it comes in, and what happens when it does not come.
- `hall`: a world that builds an arena when it is told to

## test/audio.test.ts

- The sound: every name the code asks for is in the bank, and every word a scene may send means the right thing.
- a word that another one already brings
- one is on its way, two wait
- `words`: the scene stretches time, so does the file
- `paper`: a mixer that makes no sound and writes down what it is asked for

## test/blow.test.ts

- What a blow looks like when Dawn Mage gives or takes it: the weight behind her fists, where they end, how she gives way and how she falls.
- the arm is out .62 m and she stands .5 m away: without the way made ahead the fist would be a hand deep in her
- `JOINTS`: a body that stands upright: joints where a person of 1.75 m has them, the hands in front of the chest

## test/camera.test.ts

- The fight camera: a whole match between two computers, and in every picture both fighters are in it.
- the same two places as in src/view/world.ts: who is gone is followed to where they come out
- a super or throw ends with both somewhere else: the scene's own camera carries that over, only the picture edge counts here
- `a`: thrown back while the picture swings around the blow

## test/cheer.test.ts

- The winner of a round shows it: once, when the beaten one lies there and no replay is about to cut in. After the match the win scene does it.

## test/cinema.test.ts

- Every scene played from start to end without a picture: real numbers only, no limb that jumps, planted feet that stay, hands that reach what they hold.
- feet: all the way a standing foot slides, added up over the whole scene. Sable starts from the wider guard, which costs LAST LIGHT one centimetre more than before (.30, .31 at 120 pictures) metres in 1/60 s: the hardest slam stays under 48 m/s. At 120 pictures a second a whip is measured over half the time, so its short peak is seen and not the mean of two steps: that peak may reach 60 m/s
- a button at any moment: everything that should have happened has happened, and the last picture is the one of the whole scene
- names and numbers of the result stand on the left: the winner stands right of them, on an upright screen in the middle
- the hall has a steel plate in front of the furnace: he stands on it, not in it
- the sole of the foot he stands on: its joint, less the height of that joint over the floor
- the figure of steel is dressed: its clothes are dark and rough, its skin is bright. The names come out of the real files
- the head stays in the picture in both shots. From 506 on the shot is about his face and his finger, so the head of steel may stand lower
- the rails of the ring stand at 5.0 to 5.5: a lens in there shows a black post
- every bone lies in the piece that carries its name: the left boot does not fly off with the left arm
- what falls out of the machine at the end is seen, from the air to the floor, beside her and never in front of her face
- behind the loading picture: everything the cues bring in has been drawn once, and afterwards nothing of it is left
- the black bars cover 11 percent at the top and at the bottom until the result comes: the head of the winner stands between them
- a hand that hangs down at the end hangs beside the hips (their joints are .11 to the side, the body ends at .18), not in them
- after a finisher the result stands beside the winner: on a wide screen clearly on one side, on an upright one in the middle, and it stays so
- the scenes of the recorded fighters call dust, steam and beams without asking whether they are there. They run unseen before the first fight, and one missing name stopped the whole start
- the last picture of a finisher stays behind the result, and there the players may change sides. The scene then has to show the one it hid, not the one who stands in that place now
- `ENDS`: finishers, entrances and win poses run on their own clock, the rules wait. Who does it
- `stage`: the same loop as src/game/game.ts and src/view/world.ts, without drawing
- `stage.cutter`: stands in for the cutter of the fighters: it only remembers what was asked of it
- `dash`: a move that is meant to be too fast for the eye
- `apart`: in pieces: THOUSAND CUTS by the fighter's own cutter, the others by the one of the scenes
- `bones`: the colour each material is given in steel, read from the program
- `off`: how far from the middle a place stands: 1 is the edge of the picture

## test/cloth.test.ts

- A ring of cloth around the hips: it is late, swings past, stays near its place and out of the body, and comes to rest.
- `off`: each point against its own place: how far, and how far toward the middle of its row

## test/combo-count.test.ts

- `sequence`: Run from the button press through recovery, with the real scene schedules.

## test/contact.test.ts

- The free bodies: where a blow lands, the limb touches the body, not half a metre behind it and not in the air in front of it. Played by the rules, posed by the real clips and skeletons, measured from the side.
- the floor throws them up, not the fist: as far as the wave goes
- a sweep passes where the feet were
- `BODY`: joint to joint, and how thick the body is there
- `land`:
  - one blow against somebody who just stands there. gap: metres between the two when it starts
  - the distance once the stop is over
- `land.over`: the last picture of the stop: the limb that reaches furthest, against every part of the other body who came out behind the other one is measured the same way, only mirrored

## test/corners.test.ts

- too far to grab
- Let both fighters recover from the special before offering the next grab.

## test/crowd.test.ts

- The crowd as the game builds it, from its real file. Only the pictures are missing: there is no browser here
- Vite reads the layout as a module, Node wants to be told

## test/cup.test.ts

- Let the test runner finish connecting its own output before counting listeners. Each table starts five workers. They forward their own output with backpressure so they do not each install a set of pipe listeners on the test runner. Check both immediately after launch and after all results arrive.

- The tournament: 2000 matches at equal level with each of the two tables of numbers, half of them with swapped sides. Neither fighter may win more than 55 percent.
- 400 matches of two equals scatter by 2.5 percent: one level alone may be three times that away from the middle. The seeds are fixed, so the answer is always the same
- `LEVELS`: all levels play at the same time. No match is played twice

## test/depth.test.ts

- Shadows compare distances with a depth picture. Not every browser can: the game asks once and brings its own way for the others.
- `says`: a renderer that draws nothing and answers what it is told: left half in the shade, right half in the light is right

## test/drills.test.ts

- somebody who knows these starts with the combos
- the whole way as somebody plays it: real blows in a real fight, with every fighter there is
- `lesson`: somebody who has never played: one key at a time, and no combo before that

## test/duel.ts

- Two computers fight a whole match, as fast as the machine can. For the tests and for tuning. node test/duel.ts 3 200 wins at level 3: both fighters, both seats
- `duel`: a, b: { who, level, style, seed } or { who, play: (me, foe, match) => keys }. watch(match) after every step
- `wins`: share of n matches that this level wins against the one below it
- `share`: share of n matches that Mako wins, half of them on each side. free: with the numbers of the free bodies

## test/face.test.ts

- The moods of the faces.
- what she does not have of her own stays as it is

## test/facts.test.ts

- What the moves list says (src/ui/facts.ts): the basics first, and for every skill a few words that are true for its data.

## test/finish-arms.test.ts

- `frame`: Resting body facing +X, left shoulder along -Z. Reuse the same clip on a broad frame.
- The same gesture has to follow the torso through a strong lean.

## test/first.test.ts

- The first evening with the game: somebody who has never played wins the first fight by trying things out, hammering one button is not enough, and every combo of the move list works.
- level 1 is mild on purpose: one button is what most people press in their first minute
- `evening`: one match of a newcomer against a computer opponent. first: seconds until they land something
- `CURIOUS`: newcomers who try things out. The one with a single button has a test of his own, and masher.test.ts

## test/floor.test.ts

- The open world: everybody walks around in one hall, and a challenge that is answered becomes a fight.
- packs arrive two or three at a time
- no fight waits there: no bars, no choice of fighters on the way
- and the blow he shows
- no thank you
- taken back
- and yes
- one leaves: the other is back among the others, with the own fighter
- the title ends it
- `server`: a small copy of the server (marginsystems/owa-realtime, src/floor.ts), with as many players as one likes
- `dice`: everybody comes in somewhere by chance: here Ann on the right and Cid on the left, out of the way that Bob walks
- `him`: Bob walks, and Ann sees him walk

## test/flow-room.test.ts

- The private room that stays open while its owner fights the computer: a hidden page keeps it, the friend is announced, its end or its closing leaves the fight alone, and the visit counts none of it as a public search.

## test/flow-scout.test.ts

- The line that hears of a waiting opponent, in the hall and on a result: it takes nobody along, it is renewed after two minutes, and it is patient with a relay that is not there.

## test/flow-search.test.ts

- The search for an opponent on the relay of `test/lone.ts`. Time is set by hand, so the three seconds of the notice and the five minutes of the queue take no time.
- What it guards: the hall line stays open beside the queue, a ladder fight goes on under the search, a found opponent is announced before the fight makes room, the run is there again after the duel, an opponent who leaves too early starts the search again, and `queue`, `paired` and `cancel` are told once each. A fight against the computer is never told as a found opponent.

## test/flow.test.ts

- The way through the game: every screen can be reached and left, rounds go over into each other, one press is a rematch, a tape plays the same fight again.
- the tape leaves out the entrance, so its last step is not the last tick of the match it was taken from
- The new cards start empty. Check them before the game advances a step.
- the rules themselves cannot go on: the title comes, and from there everything works again
- the very next fight breaks as well, at once: the title comes again
- even when the fight behind the title breaks, the screens still work
- `beat`: goes on striking until the round is over
- `beaten`: two rounds, in each of them a few blows that nobody blocks
- `tab`: one tab of a browser: what it keeps, and a page that can be loaded again. The next page has the two who are asked for, as main.ts loads them
- `u`: the same fight again, with the win before it
- `slow`: the first pictures are not drawn, they tell how fast the screen is
- `film`: a stand-in for the scenes: one that runs on its own clock for so many seconds
- `stage`: entrances and win poses that are scenes too, as the recorded fighters have them
- `p`: without scenes: plain shots, the same way
- `roster`: Dawn uses one body and shares her entry across both tables. Only the recorded table has Vesper, Flint, Wren and Bram. Using the free table for a mixed pair silently changes those four to Sable or Mako.

## test/fronts.test.ts

- The order in which solid things are drawn (src/view/fronts.ts): two-sided parts of a body in two goes, and the card is left as three.js expects it.
- `renderer`: a renderer that only writes down which side it left out while it drew. Like three.js it says for every material whether a side is left out at all, but never which one
- `m`: a phone keeps the list it has, and so does a blade, also when a nameless copy for its shadow comes by

## test/fx.test.ts

- The effects while the game loads: each call of warm() shows all of them in one picture, and after it the air is clean again.
- three.js calls this for everything it draws
- `warn`:
  - node loads no pictures: smoke and splashes stay away, the rest does not need any
  - the dice of the effects start the same way each time, so nothing but the depth may differ
- `SHOT`: a match that is only a list of shots, and a camera in front of it
- `ring.burning`: every fire that burns: its radius, and how much of it is left
- `ring.next`: one picture of the game: the bodies and the effects first, then the shots, as in game.ts

## test/game.test.ts

- The small parts of the flow: slow motion, size of the picture, the ladder, what is remembered, the first hints.
- the end of the round takes away what waits for its moment. A path hint that came early goes on
- `machine`: a machine that needs so long for a full picture, on a screen with so many pictures a second
- `m`: about .09 s for the full picture and .036 s for the smallest: the rule used to count pictures, forty-five at a time, and saw none of them longer than .05 s
- `good`: a good machine that stops now and then is not a slow one, whether the stop was short or the page was away
- `lessons`: a fighter who stands there, and one who does what the test says. now(): the line that is on the screen
- `lessons.swing.side`: who strikes. The names are those of the events of the rules
- `skillOf`: hers is there for who keeps the button down
- `blows`: walks toward the other one and presses something, about four times a second, and after three blows steps back for a moment
- `lostFight`: a lost fight that the test tells blow by blow
- `evenly`: these cost no health: they come when no single mistake did

## test/guests.test.ts

- `hall`: bodies without a picture: they only remember where they were put and whether their memory was given back

## test/guided-finish.test.ts

- `prompt`: As in a real knockout, earlier inputs must go away when the prompt opens.

## test/hall-rival.test.ts

- The computer in the open world. It waits, it says what it is, no fight starts without a press, a real player makes it leave, and the ladder goes on from the hall. The last test walks every fighter through every arena, also those whose bodies are not in this repository.

## test/input.test.ts

- Controls: no press gets lost, nothing keeps walking, keys can be changed and are remembered, gamepads may come and go.
- A real second tap still counts when the first key was released.
- two players: one gamepad takes the second seat, two take both
- `d`: by place, and what is printed there in France
- `f`: whoever gave the place something else to do keeps that

## test/kitcup.test.ts

- The tournament of the fighters with moves of their own: everybody against everybody at equal level. Sable against Mako is played in cup.test.ts.
- `all`: 800 matches a pairing scatter by 1.8 percent. The seeds are fixed, so the answer is always the same

## test/kits.ts

- Tournaments between all fighters, each with their own numbers, and people who hammer one button. For the tests and for tuning, on all threads: node test/kits.ts 200 [level ...] the share of 200 matches a level that the row wins against the column node test/kits.ts hammer 40 [kit or button ...] how often somebody wins who knows only one button, level by level, over all rivals of the other style
- `hammer`: one move again and again, as unevenly as a hand does it. walk: goes forward between two presses
- `pair`: matches that a wins against b at equal level, half of them on each side. A draw is half a win
- `play`: many jobs in small pieces, whoever is free takes the next one. The answers come in the order of the jobs, as shares
- `cup`: the share that a wins against b: { 'vesper sable': [all levels together, level 1, ...] }
- `overall`: what each of them wins over all their pairings
- `mash`: how often one button wins, over all rivals: for each row { a, id, walk } the shares level by level

## test/kits.test.ts

- Every fighter has moves of their own: the first two fight as they always did, and what the new ones can do is in the rules.

### The split

- one thing changed on purpose, with REVISION 4: Sable's light string ends in the low kick (B goes on into dB, not C) and one was added for each, with REVISION 5 to 8: back and the special button (test/skills.test.ts). Without it the numbers are the old ones
- This fighter samples the neural hands and procedural clip bank.
- no two of them read alike
- `kept`: the old fights without the new move, or a hand that holds back and presses the button would find it

### One ball of fire at a time

- `m`:
  - the ball of the other one does not count
  - it is tough only once
- `n`: Sable's knives are as they were

### In the game

- on one rung the next rival is there before the press, on the other after it

## test/lessons.test.ts

- An independent observer on the same real swings recognises the technique without any access to the drill result or partner script.

## test/line.test.ts

- `card`: a card that is through with a picture so many ms after the one before, on a screen of 60

## test/lone.ts

- One player against a small relay made of arrays, with a clock that is set by hand. `test/flow-search.test.ts`, `test/hall-rival.test.ts`, `test/flow-scout.test.ts` and `test/flow-room.test.ts` share it.

## test/maker.test.ts

- The title says who built the game, and the line leads there without ever starting a fight. A fork is asked to keep it (see REMIX.md, Credit) and to put its own name beside it.
- `page`: as much of a page as the line needs

## test/masher.test.ts

- Hammering one button is no way up the ladder: the rivals catch on after a few repeats and hit back, and whoever plays with more than one button does not notice any of it. The seeds are fixed, so the answer is always the same.
- the first rival is mild on purpose: most people press one button in their first minute, and somebody who never wins with it goes away. So about one in four gets through, a slow hand more often
- a slow hand on the light button: the easy string must not carry it on into the hard blows. Wren's went through five blows and won more than half of the first fights, Sable's through four and still won one in four on the fifth rung
- not with Sable's light and strong buttons: their strings end in a low kick, that alone is too little for the second rival
- and they do beat the early ones
- a blow that lands is felt at once, and a body that stands elsewhere is seen at once
- `PLAN`: everything is played at the same time, on four threads
- `when`: twelve fights each were too few to tell: over sixty the last one is one second quicker than the first, the fourth two and a half
- `was`: hammers until it is caught, does nothing for one and a half seconds on its feet, then presses once
- `LINES`: whole matches against strings of one, two and three blows with breaks between them
- `broken`: and by force: it blocks a blow and waits for the next one of the string, but something else touches its guard and nothing follows
- `touched`: two worlds with the same hammering from afar, in one of them it stops. The blade and the blow into the floor do not move the body, so nothing but the move itself tells. Who lies on the floor and presses gets up elsewhere, and that is seen

## test/mashers.ts

- People who found one button and never stop pressing it, and people who do not. Measures how often each of them beats the rivals of the ladder. For the tests and for tuning: node test/mashers.ts 100 share of 100 matches won against every rung, on all threads node test/mashers.ts 100 rung0 only the first rung. others: people who do not hammer. mirror: against their own likeness, which the ladder never offers. free: with the numbers of the free bodies node test/mashers.ts 60 kits all fighters, each against the rivals in the order the ladder sends them. Names of fighters or of hands: only these. worst: every rung with each of the five rivals, shows the highest share and the rival this hand beats most often
- about four times a second
- `masher`: a hand that hammers: some steps down, some steps up, never twice the same. press, pause: [shortest, longest] walk: goes forward all the time down: ducks, all the time or, when it walks, while it presses
- `mixed`: somebody who plays: walks up, mixes blows, sweeps, throws, jumps in, steps back, often sees a slow blow in time to block it and then hits back. As uneven as a beginner
- `OTHERS`: everybody who does not hammer. level 1 and 2: the computer itself as a beginner
- `bout`: one match by the rules of the ladder. The rival is the other fighter, as in the game. alert: false is a rival that never catches on
- `won`: share of n matches that this hand wins. A match that never ends counts for the rival
- `table`: many cells at the same time, the answers in the same order

## test/match.test.ts

- The rules must hold with any input, and the same input must give the same fight.
- a lash is light until the last one, which throws them down. A small solid blow counts as light, a bigger one lies between light and heavy
- this one is there for who keeps the button down
- a slow blow is measured against somebody who still stands there when it comes
- `TABLES`: the numbers of the recorded fighters and those of the free bodies: the rules hold with both
- `hold`: holds the keys for n steps
- `play`: a whole match with random input. watch(m) is called after every step
- `run`: the attacker is one step before contact; q is behind, so the clock decides the round

## test/monkey.test.ts

- A monkey plays: random buttons, screens, pauses and page changes, through the whole flow. Nothing may break, and afterwards somebody patient still gets into a fight that listens to the keys.
- `scenes`: scenes with a clock of their own. all: entrances and win poses too, as the recorded fighters have them
- `hears`: the walk shows that a key arrives, also against the wall of a corner. A blow of the other one may come in between, so there are some tries. Both are whole again, so the round hardly ever ends meanwhile, and then nothing is asked

## test/motion.test.ts

- The blur of fast limbs: every mesh of a body smears by its own way, also what hangs on the body without joints.
- `card`: a card that keeps where each mesh was when it is drawn. As in three.js the mesh is asked first, then the material, and the numbers only go over when the program changes or the material says so

## test/night-market-audience.test.ts

- `palms`: Reconstruct the two palm pads from the actual skin weights on each LOD. A distance between wrists alone would also pass with both hands face down.
- The delayed entrance and the blend have finished.
- far stall
- next to the impact
- `calm`: Turning towards a jumping fighter must leave both boots where the source clip planted them, for every body type and its mirror.
- `play`: A local hit interrupts a chant with a delay, even if a smaller crowd-wide cheer arrives before the first person has recoiled.

## test/night-market-cinema.test.ts

- The market uses the ordinary arena fall for choices that need Foundry machinery.
- `choice`: Start a short tape on the frame the winner can choose, using the real selection buttons, flow, match and cinema without rendering either rig.

## test/night-market-lane.test.ts

- The second fighter leads with the other foot while moving along +Z.

## test/night-market-rain.test.ts

- A drop, its rebound and its ring must agree on where and when they meet.
- More than one main drop can be in flight from a high hem.

## test/night-market-roam.test.ts

- A long attack step or a push from another player cannot cross the rail.
- A missing packet near an edge lets the visitor run on for a moment.
- `first`: The target moves along the edge as the sender rounds the far corner.

## test/online-finisher.test.ts

- `seat.kept`: table's default cinema is null. Pass undefined to use createGame's real cinematic director and silentWorld's public skeletons, takes and props.
- `seat.observe`: Count each confirmed pair at the entrance to onlineSteps, even if the game returns before calling Match.step. Compare snapshots by this index.
- `seat.feed.draws`: Each browser sees real elapsed time in its own draw increments.
- `command.me`: Walk toward the rival, striking hard until a genuine second KO. Choose the prompted finisher, then vary held direction to expose skipped pairs.
- A faster rival can leave before our own film has finished.
- `common`: Results open on a draw boundary. One browser can read an extra tick or two after combat is over. Both must observe every common pair identically.

## test/online.test.ts

- `arcade.socket`: every connection has a socket of its own, the last one counts
- nobody is left in the menu: the open world goes on, with a connection of its own
- the server pairs only those whose rules are the same
- the open world has nobody to hit, so the training is there for whoever is online as well

## test/opener.test.ts

- The blow that opens a super: while the rules stand still it is seen to land, and only then the picture cuts to the scene
- `ring`: the loop of src/game/game.ts and src/view/world.ts with bodies that only stand there

## test/order.test.ts

- The hall is drawn from near to far (src/stage/order.ts): the same triangles, the same corners, only their turn changes.
- turned round, what lay behind is in front now: 0 before -7
- `walls`: one wall of size x size metres for each depth, all in one mesh, far ones first as the file has them
- `turns`: what lies on the floor before it, the rest after it, all of it after the fighters and before the sky
- `make`: two and three are the same wall along the way of the look, the second one cut along its other diagonal

## test/pack.test.ts

- Every joint of the pack body must sit where its skin expects it, in every frame of every clip.
- the shoulder slides with the arm on purpose
- `jointsOf`: the joints of a GLB in its rest pose, in its own space

## test/patches.test.ts

- On phones the renderer must keep everything visible to the camera and everything that casts a shadow into the picture. See [patch selection](../../src/view/patches.ts).
- `hall` lays out clusters of small triangles. `card` records what the renderer would send to the graphics card.

## test/people.ts

- People who play for the first time, as well as a script can be one. They press late, unevenly and without a plan. The same seed gives the same person.
- `finger`: a finger: presses something for a few steps, then waits. rhythm: [shortest, longest] steps between two presses
- `PEOPLE`: way(me, foe, match) gives the keys of this step, the same as the computer opponent does
- `one`: walks up and hammers one button
- `wild`: tries every button there is, in any order, and wanders about
- `jump`: jumps in and kicks, again and again

## test/rate.test.ts

- The settings page reports the frame rate of the last fight using [the rate tracker](../../src/game/rate.ts).

## test/remix.test.ts

- REMIX.md is a guide for agents that change this game. It may only name files and values that are there. This test is for the repository of the original game: if a change turns it red here, the guide sends people to something that moved, so put the new place into REMIX.md. A remix changes those very places on purpose, so it deletes this file. All tests of the game itself stay.
- `NEW`: the files that the worked example makes, and the one that only the published game has

## test/rivals.test.ts

- Decision tests use a real rival and its public inputs. No timers, rendering or audio.
- `passive`: Less raw health than the player even when ahead on the clock.
- `lows`: Let the rival observe each block while busy, then ask for a fresh plan against an identical, idle player in both histories.

## test/roam-stance.test.ts

- `turnedOut`: Also exercise a T-pose with spread shins and turned-out boots like the recorded heavyweights, without needing any of the optional models.

## test/roster.test.ts

- `old`: a build from before Wren and Bram shows neither of them, one that has them shows all seven
- `next`: both are here already
- `looked`: the pick of the one who was looked at
- `both`: the first one comes along
- `kept`: a ring that keeps finished fighters

## test/runner.test.ts

- The runner of the cut scenes: which scene runs, when it ends, and that it gives everything back.
- `play`: the real loop of the game with a scene that has its own clock

## test/seams.test.ts

- The seams in the painted skin: both sides of a seam get one tone, a place where something else is painted stays as it is, and the change fades out
- `skin`: two flat pieces, left and right, that touch at x = 0. In the picture they lie apart: the left one in the left half, the right one in the right half

## test/search.ts

- Looks for the best combos of a fighter by trying everything: a wide search over copies of the match. The tests use it to prove that every combo ends, and it is the way to find routes worth learning: node test/search.ts sable 0 (fighter, bars of meter at the start)
- `search`: x: where the attacker stands, meter: bars, wide: how many states are kept, deep: moves in a row at most returns { damage, hits, route } of the most damage and of the most hits
- `search.count`: press, then wait for the next moment to decide
- `search.seen`: keep the strongest and the longest, drop states that look the same

## test/ring.ts

- `until` checks the condition before taking a step. An event on the final allowed step succeeds. An unmet condition must fail before the helper can advance another step.

## test/skills-view.test.ts

- A replay can hide a body. When that override ends the body returns. If an entrance hides it separately, the effects update must leave it hidden and turn off its shadow.

## test/skills.test.ts

- The moves on back and the special button: Sable burns up and comes out behind them, Flint leaves himself standing there in stone, Vesper sends an arrow along the floor, Mako lets a red-hot casting fall where they stood, Bram tears the floor toward himself with them on it, Wren leaves burning coals between the two, and the Dawn Mage hangs a ball of lightning in front of their faces: with a bar, or when the button is kept down.
- `ring`: two fighters face to face. side: where the one with the move stands, 0 left. at: the place of the first one, gap: metres between them
- `r`:
  - full, back is a super like every other way
  - the Dawn Mage has her bolt there. With a bar, or with the button kept down, it is the ball

### VANISH

- a blow, a throw and a shot that go right through the place where she was
- `w`: the guard to the old side is no guard any more

### HEADSTONE

- there is time for one full string, and the first blow breaks them out
- `j`: a jump goes over it

### DROP FORGE

- `one`: the hot one shrugs off the first blow

### DRAGLINE

- `over`: and who comes down on him finds him on his knees

### The ball of lightning

- `PLAIN`: without a bar the button is kept down for `n` steps
- `t`: pressed again on the step that counts is not kept down
- `l`: whoever strikes while she still holds it stops it: nothing leaves her hands
- `low`: under the ball the bolt finds whoever only crouches
- the button for a bar does the same while one hangs there, and the bar is not spent
- `g`: a guard down low stops the one and lets the other pass

### The coals

- `p`: just in time: her foot is turned away, and nothing flies off it either

### The opponent

- `drill`: what comes of it when somebody does nothing but this move, again and again, against a rival of this level: [how often, how often it was right]

## test/slots.test.ts

- Which slot of the card a texture gets on a phone (src/view/slots.ts). A wrong one shows as a wall with the picture of somebody's face, so the cases are the ones where two textures could meet: one material, more textures than slots, a slot that changes its owner, two kinds of sampler.
- `bench`: hands out slots as three.js does, from 0 for every material

## test/sound-start.test.ts

- When a phone unpacks the sounds: 150 MB that nobody may hear.
- `start`: the page of the game, in another page or alone. first: what that page said before the code of the sounds was there

## test/sparing.test.ts

- Lists of a shader are sent only when they changed (src/view/sparing.ts). What the program holds afterwards must be the same as with three.js alone.
- Samplers are the exception: on the light version they follow the table of src/view/slots.ts, not the count of three.js. There it has to be true that every sampler points to the slot where its own texture is bound.
- a fight: most lists stay as they are from one picture to the next
- `card`: a card that only remembers what each place of the program was given

## test/stage.test.ts

- The stage: the baked files belong together, the browser mixes the light exactly like the bake does, and the budget holds.
- seen from the furnace: x to the right, z out of its mouth
- Mako's finisher FURNACE looks from inside out through the middle of the mouth
- narrower than a pixel: it counts for as much as it covers. A line that is drawn or not drawn breaks into dots
- `b`: a part with another number of points than the bake knows would quietly get a flat grey light
- `ask`: everybody with the look of all their parts. Only the walkers, who come last, read their light from another place in the file
- `has`: only the man in the T-shirt wears none
- `seen`: how close the bones of a hand come to the middle of the face, in every second picture of a move
- `code`: in a card with 4x anti-aliasing a value may run on past the corners of a thin triangle. Heat to the tenth power made a dot of 10000 out of it, and a flash on the wet floor
- `frag`: steel the same: a corner value below zero was a black dot, and a dark splat in the picture of the wet floor
- `meshOf`: a mesh of the packed model: its corners, where each stands and how it is coloured

## test/start.test.ts

- What a player has to load before the title. Everything that is imported at the top of a file comes along, so one small helper from the wrong file can bring megabytes with it.

## test/steps.test.ts

- Steps with the page going on in between: what a step waits for comes back to it, also when it fails.

## test/strands.test.ts

- The loose locks of a recorded fighter: every piece that has a size on the body has a way on the picture too. Without it the drawing program divides zero by zero there, and glaring dots appear at the ends of the hair
- `hair`: a strip of hair that hangs down, 4 cm wide and so many metres long. The strands run along it
- `down`: the way of the strands, straight down the picture, as cos and sin of twice the angle

## test/strings.ts

- Plays combos the way a person does, every button pressed once, and tells whether all blows landed in one go. For the tests and for finding new ones: node test/strings.ts mako "S+ dC ^ jB jC" damage, bars, and how many steps of room every press has
- `play`: waits: for every press the steps after the last contact, after a jump (^) the steps since the feet left the floor. gap: metres between the two at the start, a special that only steps in starts closer. hear: gets every event of the fight
- `rhythm`: one rhythm with which they all land, or null
- `room`: takes that rhythm and stretches every single press: room[i] is how many steps it may come sooner or later

## test/swing-timing.test.ts

- `recorder`: Record scheduled sounds without creating an audio device.
- `rush`: Each steel knock in Rivet Gun should precede its own active frame by 6 ms, even if the attack misses.
- The second slash landed at frame 19. The third starts its rush after four frozen steps, regardless of how much wall time has passed.

## test/table.ts

- The whole game without pictures, for tests: a stage that draws nothing, an interface that only notes what it was told, keys that are pressed by hand.
- `table`: screens: false is an interface that only knows its first calls and has no screens yet. ui.open is the screen that lies over the game, as in src/ui/index.ts camera: the real one, otherwise nothing moves. touch: a phone
- `table.enter`: through the title and the choice into a fight. Online there is no choice, one walks in with the own fighter
- `table.friend`: the way to a private room: into the open world, and from its pause to the lobby

## test/takes-recovery.test.ts

- During a bounce the landing pose stays near the end of the flight. A new hit changes the hit count, so the next flight leaves that final part of the pose.

## test/takes.test.ts

- Recorded fighters without their recordings: a pack that lacks takes still gives a fighter who stands and moves by the rules.
- `LEGS`: a body with real legs, recorded by somebody whose legs were 3 cm longer
- `drift`: knees bent by 57 degrees, and the whole body glides
- `n`:
  - the performer's knee goes a few millimetres through the straight leg and back
  - the right foot goes up and its toes turn past the vertical, so that where it points on the floor changes to the other side

### Two bodies made of a few balls, [bone, forward, up, thickness, sideways], head and trunk first, and a blow between them

- `flight`: One flight by the numbers of the rules: [the choice, the body] for every step from the blow to the floor
- `recovery`: Short recoveries are easy to miss when one picture spans two simulation steps.

## test/threads.ts

- Many fights at the same time: each job on a thread of its own
- `JOBS`: job: 'share' { level, n, free } or 'wins' { who, level, n }, see duel.ts, 'won' { list } of cells, see mashers.ts
- `apart`: whoever waits for it hears about a mistake

## test/trace.ts

- One number for everything that happens in fights with random buttons: the same rules and the same numbers give the same one. For the tests that hold old fights as they were.
- `trace`: a, b: the fighters as Match takes them, fights: how many, steps: how long each may last

## test/track.test.ts

- The keys of the cut scenes: feet that stay, limbs that arrive on their frame, nothing that shows a broken number.

## test/unseen.test.ts

- Parts of a body outside of a picture are left out of it (src/view/unseen.ts), and never one that could show.
- the balls of one part for each picture: first the foot, then the head
- its shadow is drawn in the same go
- `part`: a part with corners all over, each listening to up to three joints
- `corner`: where the card puts a corner, as in MOVE
- `reach`: how far the ball that comes nearest to the picture reaches over its side, each ball moved by its own joint alone
- `real`: the card has to know a part from this picture before it may be left out, and again when its material was changed. What never got to the card does not count

## test/view.test.ts

- The camera that looks for the best place to see a blow from: everybody is in the picture, and nobody stands in front of it.
- poor: from nowhere could the first shot show anything well. It is left out when two others are there
- he flies back and turns until he lies there
- `seen`: where a point is in the picture, -1..1 from edge to edge
- `body`: a simple body: x where it stands, look: the way it faces, lean: how far the head is thrown back
- `BONES`: two simple figures and a world that writes down what the replay does

## test/walk.test.ts

- `walker`: Last frame repeats the first. Make both the duration and the distance differ.
