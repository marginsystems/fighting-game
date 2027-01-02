# Notes on sim

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/sim/frames.ts

- Reads the frame data out of the rules themselves: it lets one fighter do the move to another one and counts the steps. Used by the training screen, the move list and the computer opponent, so all three always tell the truth.
- `keysOf`: the buttons for a move, for a fighter who looks along `face`
- `trial`:
  - runs one move against a standing or blocking opponent. gap: metres between the two block: from which step on the other one holds the guard. Not from the start, or a slow blow would meet nobody, because holding back also walks back
  - from the top of a jump
  - the last step on which each of them got free
- `trial.low`: away from the blow, also from one that comes out behind the back
- `trial.own`: the training partner heals, so losses are added up as they come
- `table`: the table the game plays with right now. The move list asks without a match, and it has to show what counts in this game
- `kitIn`: whose numbers a fighter plays with in a table: their own, or those of their style where the table has none
- `frameData`:
  - what a player wants to know about a move start: steps until it can hit active: steps it stays dangerous total: until free again hit, block: steps of advantage (null: knocked down or not blockable)
  - the last one: a match or its options
- `frameData.hit`: in the air it depends on the height
- `moveList`: the move list of a fighter: what to press and what it does. keys: words the interface turns into signs
- `STRINGS`: combos worth learning, from easy to hard. ^ : jump after them. Every one is played by test/first.test.ts, press by press

## src/sim/match.ts

- The rules of the fight at 60 steps a second. Same input, same fight, every time. Knows nothing about pictures or sound: it only tells what happened.
- `Match.constructor`: finishers: the loser of the match stands up once more and the winner may choose how it ends a, b: the fighters, by kit fighters: the table with the numbers of both meets: a blow closes the last gap itself, in the stop. The recorded fighters do that in the picture (src/anim/mocap/apart.ts)
- `Match.start.stay`: everybody keeps their place, for the next round of a match
- `Match.again`: the next round without a cut: the beaten one gets up, both walk to their places, the wounds close
- `Match.step`:
  - one step of 1/60 s. a, b: bit fields of held buttons
  - presses and taps do not get older while the bodies stand still
  - everything stands still, only the distance between the two may close until the limb touches the skin
  - Only now are both contacts resolved and the length of the freeze known. A parry also advances the clip and stalls the attacker after the freeze.

## src/sim/limits.ts

- `REVISION`: Goes up with every change here that can end a fight another way. Together with the tables it marks old tapes as old (src/game/replay.ts), and test/kits.test.ts fails when it was forgotten
- `IN`: held buttons as bits. X and Y pick the first or second finisher directly (a finger on its name)
- `COST`: what a blow costs: how much it wears a combo out and how much of the juggle budget it takes
- `BUFFER`: steps a press stays wanted, two taps make a dash, a block counts as a parry, a freed one cannot be thrown, the winner may choose a finisher
- `NEAR`: only where the rules bring the bodies together (`meets`): a blow already counts so far from the skin, and so far a fist sinks in
- `LIES`: metres of floor a lying body needs on the side of its legs
- `RISE`: steps from the floor to the feet. Who attacks into it counts with it, see ai.ts
- `EASY`: the string that comes by itself, from one button, against the same blows pressed by hand
- `STATUE`: the double that FLINT leaves behind: half its width, how high somebody has to jump to get over it, how much further in front of him it is put when the wall is at his back, and how fast it slides there (metres a step)
- `CRANE`: how high over the floor the castings of MAKO hang until he lets them go, and how tall they are
- `reaches`: steps until a casting that is let go reaches somebody so tall
- `JUGGLE`: so much a falling body can take before blows go through it

## src/sim/fighter.ts

- `footing`: so much of the floor on both sides of its middle somebody stands on: nobody fights with the feet together
- `comesOut`: burnt to ash and not in the hall right now (`gone` in moves.ts): nothing meets them and they meet nothing where somebody who is gone comes out: behind the back of the other one, and in front of them where the wall is behind it
- `Fighter.constructor`: id: whose numbers. kit: the fighter, who: the style, for everything that is only seen and heard. The free bodies have numbers for the two styles only
- `Fighter.def`: `id` is the move of the rules (fS+), `move` the clip that shows it (fS)

## src/sim/input.ts

- `readInput`: only a fresh tap back can parry: hammering the key does not
- `readChain`: Dawn Mage links overlapping punches in press order. Only a fresh tap requests another strike, and throw stays on its dedicated button.
- `readChain.end`: A fast four-button string can arrive before the jab lands.
- `moveFor`:
  - what a button means right now: place, held direction and meter decide. T is the special button with fire in it
  - forward and a button is a move of its own only for who has one, and only from the stand: in a string everybody holds forward
- `nextMove`: the newest wish in the buffer that is allowed right now. Dawn Mage on the ground in a fight is the exception: the oldest one wins there, so a chain comes out in the order it was pressed
- `hasShotOut`: is an own shot in the air that keeps this move from beginning?
- `nextGroundMove`: on the ground anything may start. While the loser sways only plain blows, the finishers have their own keys

## src/sim/act.ts

- `wayHome`: which way to walk to one's place, 0 when it is time to brake
- `act`:
  - who is ash cannot be looked at: they go on looking where she was
  - late in the dash you may already block
  - a way out of blocking: one bar for the hot rising blow
- `act.w`: steps start and stop with weight: he gathers speed, and brakes before he turns or stands
- `act.away`: kick off the wall: tap away from it
- `act.base`: any button gets up early, holding down stays a little longer

## src/sim/attack.ts

- `beginMove.links`: Charge is per fighter and only survives consecutive confirmed hits. Changing state or starting a fresh round cancels the sequence.
- `growMove`: the button is still down: from this step on it is the other move, in the same cast
- `runAttack`:
  - Punches can be shadow-boxed at range. A roll needs time to get back over the feet before the first counterpunch.
  - A cross closes the gap only until the knuckles meet the target.
  - no floor, no fire on it
  - two buttons, not quite at once
  - a landed blow can flow into the next one
  - the same button again: the easy string, or a second blow of its own
  - after them into the air
- `canFollow`:
  - may move e (called n) follow the landed move d
  - fire turns one special into another

## src/sim/motion.ts

- `touchDown`:
  - feet or back meet the floor
  - out of the air like a block, and it stays one
- `reachOf`: how far apart the two stand when blow h of f just meets the skin of o. 0: it is no fist and no foot that meets there
- `roomFor`: a blow makes room for itself: while it winds up the two bodies make way, until the limb can be stretched
- `closeGap`: a blow landed: this far apart the two will be. The attacker follows by a hand's breadth or two at most. Both hit on the same step: each gives way by half
- `meetBodies`: in the stop after a blow: the one who was hit goes back as far as the limb needs, or the attacker goes along with the blow
- `meetBodies.w`: the share of the second one
- `vanish`: At the end of a step: who has just gone up in ash, and who comes out of it. Both places are found before anybody is put there, so neither side has the first word
- `stepOff`: a: lies or gets up, with the legs toward the other one, and needs that much floor. b: cannot walk into them, a jump goes over

## src/sim/boxes.ts

- `isUnstoppable`: nothing gets hold of them now: such a move goes right through the stone
- `liftOf`: a move that takes the feet off the floor without a jump: how high the body starts right now, 0 when it lies there. Else nothing
- `duckOf`: a body that folds down in the middle of a move: no part of it is higher than this. Else nothing
- `passesUnder`: what stays low goes through under legs that are up
- `hurtBox`: shot: legs drawn up in a jump clear a blade that would still catch them in a brawl
- `hurtBox.w`: a body that flies is easier to catch
- `blowBox`: where blow h of f reaches right now
- `findHit`: the blow of f that touches o on this step
- `findHit.tip`: where they meet: on the side of the body that faces the blow, as high as the fist or the foot is in the picture
- `allBoxes`: for the training screen: every box that counts right now

## src/sim/contact.ts

- `hauled`: how much further away than `haul` somebody is, and the speed that carries them so far while it wears off step by step (0.86 of it stays when they are hit, 0.84 in a guard)
- `exchangeBlows`:
  - both are looked at before anybody is hurt, so neither side has the first word
  - the first blow ends the move of the other one: keep what it was
- `applyContact`:
  - trade: both blows of one step land. It holds the attacker's move as it was before
  - specials cost a little even when blocked, but never the round
  - A recorded opponent still gets the full super and a knockdown.
  - the floor takes them along: on their feet as fast as it goes, in the air so that they come down there
- `applyContact.low`:
  - block: hold away. Just in time: parry.
  - nobody blocks a floor
- `applyContact.arm`: armour shrugs blows off
- `applyContact.light`: hits in a long string hold for less time and push further, a body in the air takes only so much: every combo ends
- `applyContact.again`: one move may really launch in a combo. All blows of that move count as one: they carry the body up together

## src/sim/damage.ts

- `endCombo`: the one who was hit is free again: the count of the attacker starts over, and the victim may be launched, walled and bounced anew
- `tow`: the floor goes, and o comes along: `by` metres nearer

## src/sim/throws.ts

- `tryThrows`:
  - throws: both are looked at after both have moved, so it does not matter who is asked first
  - Paired takes require two matching rigs. Resolve the throw on stage with the same range, button escape and damage for a mixed-rig pair.
- `tryThrows.same`: each has hold of the other: both tear loose. A command grab wins against a plain throw
- `breakThrow`: both hands off: a throw that was escaped
- `runScene.combo`: A super has an opening strike, a grab has none. Count the scene's blows for the HUD and results without changing the scaling of later attacks.
- `runScene`: lie: the scene leaves the other one on the floor, else they fly on

## src/sim/props.ts

- `raiseStatue`:
  - It stands where he stood. With the wall close at his back he shoves it on, or he would stand in it himself
  - only one of them at a time
- `clearProps`: the statues go to pieces without a word about who did it: a scene begins, a round is over. What hangs from the crane or falls is gone too
- `hangCasting`: The place is chosen, once and for good. Until it is let go it hangs there, and goes up again when somebody stops the one who holds the chain
- `layCoals`: One strip for each of the two: a new one puts out the old one

## src/sim/statues.ts

- `updateStatues`:
  - whoever is thrown into it breaks it, and so does he when he runs into his own. Who comes by themselves turns to stone
  - else it is just in the way
- `struckStatue`:
  - the blow of f that meets the double of o on this step, before it reaches anybody behind it
  - what the floor is pulled away under falls over, and he has not touched it
- `petrify`: o has touched the double of f. The next blow breaks them out of the stone, and once in a combo is enough

## src/sim/shots.ts

- `LOST`: who no longer holds what hangs on him
- `updateShots`:
  - the double stops it
  - two shots that meet are both gone, but for one that is tougher than the other: it only loses that
- `hoverBall`:
  - A ball of lightning hangs on her: struck, she loses it, and when she goes faster than it does she drives it along. A blow of the other one bursts it, her own blow sends it off
  - she walks behind it, never into it: it goes before her

## src/sim/castings.ts

- `updateCastings`: It falls faster and faster, and breaks on the first thing it meets: a body, a guard, a figure of stone, the floor

## src/sim/coals.ts

- `updateCoals`: a body that comes down on it puts it out, and feels it when it has caught by then
- `updateCoals.mid`: out of it the shorter way, back to where they came from, and never into the wall
- `updateCoals.at`: the foot that is on it, not the middle of them

## src/sim/ending.ts

- `isTyped`: The prompt starts with an empty trail. Each new press must continue the visible sequence or begin a fresh one, however long the player waited.
- `isTyped.i`: Old tapes allow intervening presses but expire after 50 steps.
- `settleRound`: the last blow of the match: stays on the feet
- `drawRound`: nobody was better: both get the round, but nobody can win the match like this
- `runClock`: time is up: more health wins. Level: ten more seconds in which the next blow decides
- `offerFinisher`: the beaten one stands and sways, the winner is ready: the choice begins
- `typedKeys`: how many keys of each finisher are right so far, for the interface
- `fallDown`: no finisher: the loser goes down by one more blow or by nothing at all
- `endFinisher`: the scene of the finisher is over: the loser lies where they stood
- `startDaze`: for pages that only need the last picture of a match: stand both up right now

## src/sim/kits/blows.ts

- `hit`: Every move as data: frames at 60 a second, reach in metres, what it does when it lands. The animations hit on the same frames. hits: [from, to, [x0, y0, x1, y1], { dmg, stop, stun, guard, push, level, kind, ... }] level: high (duck under it), mid, low (block crouching), over (block standing) kind: how it sounds and what it does to the body launch: [forward, up] sends them flying trip: off their feet slam: into the floor wall: sticks them to the wall bounce: up again from the floor haul: the floor under them comes along: they end up so many metres in front of the one who pulls. A guard slides half of the way j: how much the blow wears a combo out, when it is not the usual amount of its kind A name that ends in + is the hot version: it costs one bar (`cost`) and uses the clip of the plain move (`clip`). next: what the same button does when it is pressed again after the blow landed chain: what other buttons may follow armor: [from, to, blows, 'light']: shrugs blows off, 'light' only small ones lag: steps on the floor after an air move drive: [[from, to, speed], ...] runs forward near: a run stops this close in front of the other one pace: [[from, to, speed], ...] plays part of the clip slower or faster, so a move can wind up longer without a new clip whole: nothing may follow before the last blow of the move is out loose: [[from, to, height], ...]: not on the feet. The body starts that high, so low blows and floor waves pass under it, no hand gets hold of it, and a blow that lands throws it over duck: [[from, to, height], ...]: the body is no higher than this. What comes in above it passes over gone: [from, to]: burnt to ash and out of the hall between these two steps. Nothing meets them, they meet nothing. At the second one they come out `behind` metres behind the back of the other one, or in front where a wall leaves no room statue: { at, life, stun, tough }: on step `at` they leave themselves standing there in stone, for `life` steps. Who comes or strikes into it is stone for `stun` steps. It stops one shot, and `tough` more drops: [{ mark, at, fall, wide, ... }]: something heavy that hangs from the crane. On step `mark` the place is chosen, where the other one stands right then, on step `at` it is let go, and `fall` steps later it is down. It reaches `wide` metres to each side and breaks on whatever it meets. Who is stopped before `at` lets nothing fall. With `armor` the first blow does not stop them coals: { at, from, to, lit, life, touches, dmg, stun }: on step `at` burning coals lie on the floor between `from` and `to` metres in front of them, unless the blow of the move was blocked. `lit` steps later they have caught, and burn until step `life`. Whoever of the other side has a foot on that floor burns it, whatever they do, and hops out the shorter way: no guard helps against a floor. After so many `touches` the strip is used up. A body that lies on it puts it out again: a second blow of its own on the same button, reached by `next`. It counts in full, the rest of the easy string does not one: only one own shot may fly at a time. While it does, the button gives the move named here. With `each` a ball counts only for a ball and a bolt only for a bolt, so the two may fly together keep: [step, id]: whoever has kept the button down until this step does the move named here from then on. Both share their clip, so nothing shows before that shots may be `tough`: such a shot goes through the first one it meets FIGHTERS are the numbers of the recorded fighters, FREE those of the free bodies, whose limbs end elsewhere. Match takes one of the two (`fighters`). Every fighter is a kit of numbers. The STYLE is what sounds, scenes, finishers and voices go by: two kits may share one (docs/MOCAP.md: one more fighter)
- `rush`: four blows in one run

## src/sim/kits/sable.ts

- `bS`: she burns up where she stands, and the next thing they feel is in their back. Until she is gone anything stops her, and who has turned round by then makes her pay for it

## src/sim/kits/mako.ts

- `bS`: he hauls on the chain of the crane, and a red-hot casting comes down where they stood when he took hold of it. It never looks again: a step or two away and it strikes the bare floor. The hot one lets a second go, on the place they have run to

## src/sim/kits/vesper.ts

- `bS`: a bow of fire, drawn low. The arrow flies at the height of the shins: over it, or down behind the guard. As deep as she stands, what comes high passes over her. The hot one sends a second at the height of the head, for those who jumped
- VESPER keeps you away with fire, jumps over low blows and beats jumps. Up close she is slow, and without a bar nothing gets her out for free. Only what differs from Sable

## src/sim/kits/flint.ts

- `bS`: a hop back, and he still stands there, in stone. Nobody should walk into it, and nobody should hit it
- FLINT walks through one blow and gets hold of you. He throws nothing, so he has to go over what flies with Wrecking Ball, which lies in the air as high as a chest, or take it on the armour of Deadbolt. Only what differs from Mako

## src/sim/kits/wren.ts

- `bS`: she strikes her heel over the steel like a match, and burning coals lie between the two
- WREN fights capoeira: kicks only, long legs, never still. She ducks under what comes high, wheels over what comes low, and sweeps the floor. No shot, no way out without a bar, little health. Only what differs from Sable

## src/sim/kits/bram.ts

- `bS`: both hands into the steel, and he tears the floor toward himself, with whoever stands on it. He kneels for long: who is in the air when it goes has him
- BRAM is a wrestler: slow, takes a blow to land a bigger one, and what he really wants is to get hold of you. He throws nothing. Only what differs from Mako
- his long grab is Bearhug

## src/sim/kits/heights.ts

- `HEIGHTS`: how high over the feet the fist or the foot is when it meets the other body, one number for every blow of a move. Measured on the recorded takes. There the sparks fly, and it decides whether the head, the belly or the legs give way

## src/sim/kits/scenes.ts

- `CINEMA`: Scenes that take over for a while: how long they last, when each blow lands, and where both end up (in front of the attacker). tech: so many steps the grabbed one can still tear loose
- `CINEMA_RECORDED`: the same scenes played by the recorded fighters. own, gap: where both are at the end, lie: the other one stays on the floor
- `FINISHERS`: keys: what the winner presses: down, fwd (toward the loser), back (away from them), then a button

## src/sim/kits/free.ts

- `SEEN`: The free bodies strike with clips made by hand: the same moves, but fists and feet end elsewhere. Only what differs, measured on the picture (test/contact.test.ts). to: how far each blow reaches, up to a body that already gives way box: the whole box at: the frames it hits on front: how thick the body is, seen from the side fit: another distance to meet at, also { mako: .. } for one of them only, 0 when no limb meets the body (a stamp, a scene)
- `bend`: meet is measured on the recorded takes, so the free bodies go without it on purpose: their blows meet in the middle of the box, as before the split

## src/sim/moves.ts

- `finishersOf`: the one place that picks a list of finishers. A kit with a list of its own (Grok) gets that, everybody else the list of their style. Grok's list keeps the keys of Mako's, so the same input ends a match the same way and `REVISION` stays. When `can` says that a scene of the own list cannot be shown, the list of the style is used. Against Dawn Mage both inputs of Grok lead to EVENT HORIZON, the only one that can play with her, and one card is offered. Two entries with the old keys keep every input on the tick it always had. The match itself never asks `can`, so online play does not depend on what one side can draw.
- `complete`: every move has a list of blows, a list of shots, the name of its clip and its own name
- Dawn Mage uses one procedural rig in both casts, with its own contact data.

## src/sim/kits/ranger.ts

- `strike`: The simulation knows the ticks of contact. Animation sampling never decides damage.
- `createMage`:
  - Keep the first contact sharp. Give a blocked double jab or hook enough recovery to punish, and let opponents recognise repeated jabs.
  - The down-medium is the same low kick, available in a normal string.
  - Down + meter casts an uppercut. Down + special remains the roll. Match.named and keysOf use dS+ for this input on every fighter.
  - The game records button IDs for drills, AI, audio and replays. Keep the sampled motion name separate so the two jabs remain distinct.
  - one cast, whichever of the two comes out of it
  - The inherited jumps use the free-body rig and the recorded contact heights. Keep these copies separate from Sable's unchanged tables.
- `BALL`: Whoever keeps the button down through the cast (`keep`) lets go of a slow ball instead. It rises to the height of a head and floats across, so it is there to be ducked, blocked or struck: nobody can jump it. ball: any blow of the other one bursts it, and it goes out when she is struck herself. climb: how high it rises, and how fast (metres per step). sent: what it becomes when she strikes it on herself Without a bar it has to grow first: from the step on where the bolt would nearly be gone she holds it between her palms for a moment longer
- `FULL_BALL`: One bar: at once, bigger, it goes on through the first shot it meets, and its current holds whoever it catches for long enough to be struck again
- `stormbreak`: Recover 0.68 m, more than one walk step (about 0.545 m), before firing. The charged shot travels faster so it catches a moving opponent before the lead hook's stun runs out.
- `TEMPEST`: The three-bar cast has its own hit and recovery on the stage.

## src/sim/kits/dawn.ts

- `moves`: Numeric IDs keep the first two releases' runtime API intact.
- `FOOTWORK_SPEED`: Ranger's in-place boxing steps. The Last Rites match owns travel and facing. Foot targets in a CLIP are the balls of the feet. The held ball stays still in the world as the step removes the same metres the rules advance.

## src/sim/foresight.ts

- `reads`: Grok's stance catches a blow between the two steps of `reads`. A blow he caught before in this round is caught from the first step on and 14 steps longer.
- `catches`: throws, supers, pulls and blows along the floor go through. So does a blow from further than 2.4 m, where the answer would not arrive.
- `catchBlow`: the attacker is held for 40 steps, longer than dodge and answer need. The answer counts as a counter hit but sends no second slow motion, because `src/cinema/lesson.ts` has its own.

## src/sim/lesson.ts

- `drawDown`, `setDown`: a foe in the air is drawn down while Grok's super winds up, and the first blow sets them on their feet, so the other five land as on the ground. Before, Grok drove on underneath and the chain broke after the first blow. Held in the air instead, the foe lay flat across his blows.
- `draws`: whether `drawDown` pulls this foe. The picture asks it too.
- `arrived`: the drive of this super stops in front of a foe at any height. A foe up to half a metre behind Grok stops it too: that is how far back `drawDown` reaches, and driving on would leave them behind. A foe further back, after VANISH for example, does not stop it. `Aim.path` asks the same function.

## src/sim/kits/grok.ts

- `answer`: four versions of each dodge and answer: plain, `+` with a bar, `!` for a remembered blow, `!+` for both.
- `LINK`: the first five blows of the super cannot end the round, so the last one always lands.
