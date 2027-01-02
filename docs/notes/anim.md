# Notes on anim

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/anim/animator.ts

- Turns "what the fighter is doing" into a finished pose: plays clips, melts from one into the next, keeps feet from sliding.
- `ROUND`: angles that may have gone all the way round
- `SPRING`: Little springs on top of every pose: what a blow does to the one who gives it and the one who takes it. [stiffness, damping], per step of the rules
- `LOOSE`: these swing a little past their goal when a pose melts into the next
- `Animator.kick`: A knock: how far each part is thrown at most, e.g. { chest: [turn, lean, tilt], head: [...], root: [x, y] }. The springs bring it back
- `Animator.flip`: The fighter turned round: the same pose, told from the other side, so that the turn itself can be drawn
- `Animator.play`: name: clip, t: frame (may be broken), key: a new value starts a new action, blend: frames to melt out of the old pose, df: frames passed since last time x, y: place in the fighter's own direction, slide: feet may slip (pushed back), look: degrees up to the eyes of the opponent, contact: moves on in this very step, a new action normally begins with the picture of the old one
- `Animator.play.o`: on top: the eyes follow the opponent, and the springs of the last knocks. They are not part of the pose, so the next clip does not start from them
- `Animator.lift`: a foot that leaves the floor with this clip, or comes back to it, goes on from the place where it is now
- `Animator.plant`: a foot that stands stays where it is. When the body moves on, the foot takes a small step after it

## src/anim/bones.ts

Human names the joints shared by the rig, actor and animation solver. The rig resolves a bone once by name. Missing required joints stop loading at the point of lookup.

## src/anim/choose.ts

- From the state of the rules to a clip and a frame. a: how far we are between two steps (0..1).
- `choose`: h: { anim, clock, cycle } f: fighter of the match df: steps since the last picture

## src/anim/clip.ts

- Clips: a few strong keys on exact frames, each with its own way of arriving. Unwritten parts carry on from the key before. Between plain keys the movement flows on like a drawn curve, it only rests where it turns round. The parts of the body do not move at the same moment: hips start a blow, the fist ends it, the other arm comes after.
- Movement and reaction clips set their timing explicitly. A clip may be renamed without changing its timing. Rebuilding slopes clears every channel first because the mage can replace kick keys.
- `FLOW`: how many frames each part runs ahead (+) or behind (-)
- `Clip.slopes`: the speed at which the curve passes each key: none where it turns round, never past the next key (like an auto-clamped curve in any animation tool)
- `Clip.parts`: which limb strikes, and from that who goes first
- `ease`: the plain curves, for the scenes

## src/anim/contact.ts

- Where a blow stops: a striking hand or foot ends on the surface of the body it meets, never inside it.
- `BODY`: the body as rounded sticks: from, to, thickness of a heavy and of a light body in metres
- `depth`: how deep the point at (x, y) with radius r is inside the body b, seen from the side the blow comes from. d: 1 blow flies to +x, -1 to -x
- `touch`: a: the one who strikes, b: the other one. Both as { anim, face, clip }. Pulls the striking limbs back to the surface

## src/anim/hands.ts

- `SHAPES`: Per hand 15 turns against the open rest hand, seen from the right hand: thumb, index, middle, ring, pinky, three joints each.

## src/anim/mako.ts

- `back`: How Mako moves: a heavyweight. Low and wide, fists hanging heavy, the whole body behind every blow. Keys: [frame, what changes, how it arrives]. Blows land on the frames written in sim/moves.ts.
- `CHAIN`: where the end of his chain is during S: [frame, forward, up, toward the camera] in metres from the place he stands on
- `walk`: heavy steps: each foot is lifted late and put down hard, the shoulders roll over it
- `idle`: a slow, heavy breath: the chest fills and lifts the shoulders, then everything sinks and the weight rolls to the other foot

## src/anim/mako_attacks.ts

- `S`: the chain off his forearm: across, back, across again, and one from above that he puts his whole weight behind

## src/anim/mako_reactions.ts

Mako's hit reactions, falls and recovery use his own stance and weight.

## src/anim/mocap/aim.ts

- A blow reaches its mark. While the limb is on its way, the pose it will have at contact is known, and with it the space that will be left to the other body. The one who strikes glides over that space during the wind-up: nothing jumps at contact and no fist stops in the air. Only looks, the rules have already decided who is hit.
- `LEAD`: steps before contact in which the way is made, the longest way in metres, the longest way in one step, both once more for up and down in the air
- `limbs`: the bones that strike with blow n of a clip. each: a list of its own for every blow, for a move that kicks with one leg while it stands on the other
- `blows`: the same for any fighter: one with a rig of its own names them itself (ranger/fighter.ts)
- `behind`: how many balls of the other body count for this blow: all, or only head and trunk when it goes past the arms
- `ROOM`:
  - The room for a blow that comes from too close is made on the way to the contact, not in its picture. Most of it by the one who strikes: they are in motion anyway. One whose arm bends to its mark (raise, ranger/blow.ts) only needs what the arm cannot give (meet, ranger/mageRig.ts), and a run of kicks would push away the one it wants to reach next
  - metres: all of it, in one step, and how deep a blow may go
- `Aim.constructor`:
  - cast: both fighters with anim (player.ts) and balls (apart.ts)
  - by fighter, not by side: the two change places
- `Aim.ghost`: the striking body at rule time t of a clip, seen from the place where the rules have it. Read once
- `Aim.path`: the next steps of f as the rules will move them (match.ts: attack, move): place, height and the count of the move in each
- `Aim.update`:
  - apart: how far both already stand beside the place of the rules (apart.ts), df: steps since the last picture. Returns nothing, moves apart.reach
  - out of reach after all: nobody stays bent over
  - it would pass over the head of somebody who crouches: the striker goes down with the blow, just as far as it takes
  - a slam on the floor: the shock does the rest
  - so close that the limb would end inside the other body: both get moved apart until it is out (apart.ts), and that is where the spark belongs
  - the limb goes only as far as the rest of the body has room, or both would push each other through the hall
  - gone too far: back again before anybody is pushed
- `Aim.update.mine`: the first step on which the rules will let them meet. Out of reach for one blow of a run, the next one may get there
- `Aim.update.flies`: in the air nobody stands on a floor: the limb and the body meet on the shortest way, also up and down. Most of it is done by the one who is hit
- `Aim.update.close`: an arm that aims (ranger/mageRig.ts) learns now where the other one will be. It can bend, but not to nothing

## src/anim/mocap/apart.ts

- Keeps two bodies out of each other, whatever they do. Both are made of balls along their bones, so a fist ends on a jaw and a knee on a belly. Nothing here changes a pose: the bodies are only moved apart, or the one who strikes a little closer so that the blow really touches.
- `BODY`: from, to, thickness at both ends in metres, how many balls. The chest is wide, so it has three rows
- `LANE`: both stand with the same foot in front. Each one keeps a little to one side, so the front feet pass each other instead of running into each other
- `TRUNK`: metres apart for each metre inside each other, when a head or trunk is part of it and when only limbs are, and the most in one picture
- `DENT`: in the freeze after a blow: how deep a limb may stay in the other body, and the most in one picture
- `Balls.put`: places in the ring: x of the body, face 1 or -1
- `press`:
  - how far the two are moved apart along dir in this picture. Only parts that really touch count, and nobody goes much further than the parts are inside each other: what is left follows in the next pictures. So two limbs that pass each other do not throw both bodies through the hall, and a leg in a belly is still out after three pictures.
  - a fist that goes past the arms to the body behind them
- `gap`:
  - the space between the striking bones of a and the front of b, seen along dir. Infinity when they pass each other
  - deep: how much it counts that they pass beside each other, n: only the first balls of b, for a blow that goes past the arms
- `BACK`: metres a step on the way back: nobody is pulled away from the one they have just hit
- `nearest`: the shortest way, seen from the side, that brings a striking bone of a to a part of b: [forward, up, where they touch]. A part it would pass beside in depth is only taken when nothing better is near
- `reached`: a shock runs through the floor along dir: the foot of b that it reaches first
- `room`: so far a can go along dir before any part of it runs into b, but for the bones that strike. Parts that are already past each other do not count
- `split`: how much of the way each one gives: share as asked for, but nobody goes through a wall. at: both places, dir: from the first to the second
- `Apart`: Two places, softly corrected. off[i]: metres a fighter stands beside the place of the rules. reach[i]: metres gone toward the other one so that a blow touches (aim.ts), lift[i]: metres a body that flies is moved up or down for the same reason, going[i]: still on the way there, nothing pulls back yet, ahead[i]: makes room for a blow that is about to land (aim.ts), land[i]: steps until a falling body is on the floor
- `Apart.fade`: nothing is left of the lift when a body meets the floor
- `Apart.solve`: x: places of the rules, face, balls of both, share: how much of the way each one gives (0..1), df: steps since the last picture, edge: the walls
- `Apart.freeze`: During hit stop the attacker keeps the reach earned on the way in. A wall can still force them back.
- `Apart.out.x`: where both stand now, returns how far each one goes. A finger's breadth stays, flesh gives way
- `Apart.high`: the height a body is shown at when the rules have it at y

## src/anim/mocap/arms.ts

- A kick can leave the free hand trailing like a loose weight. Fold the lead arm into this fighter's recorded guard around the turn. The other arm still leads the spin. Each pair gives the fade in and out in the original take's 30 Hz pictures.
- `tuck`: Form the salute relative to this rig's chest, before blending with the lift. Keep the elbow just outside the ribs and bring the fist in over the sternum. Rotating the two bones preserves their length and the take's roll.
- `tuck.local`: Convert the anatomical axes to chest space. Solve both targets and the shoulder chain there, so the live chest turn carries them together.
- `shapeArms`:
  - The original lift stays in the right arm. The left gathers earlier and settles against the chest with the breathing of the stance.
  - Align the knuckles with the forearm in its own frame, preserving the performed twist and a little wrist flex. No changes to finger animation.
  - The cubic sampler expects consecutive quaternions on the same hemisphere.

## src/anim/mocap/choose.ts

- From the state of the rules to a take and a picture of it. a: how far between two steps, df: steps since the last picture
- `EASY`: how freely trunk, head and both arms trail behind the hips and settle after them (player.ts). A guard is up at once, a head that was struck goes first
- `freeOf`: until the blow lands the limb that strikes and the trunk behind it are exactly where the take has them, only the rest of the body is late
- `cheers`: may the winner of a round show that it is theirs? The beaten one lies there and no replay is about to cut in. After the match the win scene does it (src/cinema). A pair without scenes, scenes = false, cheers when the camera goes to the winner (src/game/flow.ts)
- `choose.attack`: A held input can see one tick of idle between recovery and the next move. Keep the same blend whether that tick was drawn, skipped or shown twice.
- `choose`:
  - Remember the source at the switch. h.last will name the new blow on its second picture.
  - If take-off spans two ticks per picture, Sable needs only the supporting boot on the floor before the knee comes back up. Latch on entry for uneven draws.
  - HOTFOOT shares the sweep recording but is a different move.
  - At 30 Hz the single picture between take-off and a buffered knee can be skipped.
  - Reactions run on real seconds during hit stop. Start after the state reset, then pay the borrowed pose time back gradually so the take never backs up on release.
  - Count strides. The two recordings run 28 and 24 frames, with opposite feet under load. Reversing the phase with this offset best aligns both ankles on their common 168-frame grid.
  - four steps from the button to the floor: no time to wait for the first one
  - out of a scene nobody lands, the winner already stands
  - A parry skips the remaining active frames in the rules. Let the limb meet the guard at the actual contact pose before it turns away into recovery.
  - a long wind-up has time to flow out of the stance, a jab has not
  - A successful grab has already entered its paired scene. On a miss use the remaining recovery to lower the arms.
  - The blow is over and the limb on its way back: from here into the stance in one motion, before the rules let go (home.ts)
  - once on its way home it never goes back into the take, also when down is pressed or let go on the way
  - the blow is over: the legs look for the floor
  - a light blow only makes the body give and come back
  - by time, not by height: by height a body stood still at the top of its way and then raced through the rest of the fall in three pictures
  - off the floor again: it lies in the air as it lay on the floor, nobody sits up on the way
  - struck again in the air they stay on their back, nobody stands up in between
  - out of the air it takes a moment from lying to upright, and the hips stay where they hit
  - who lies on the belly gets up from there. Who was thrown lies on the back with the head to the other one: over the shoulder first, then up. A body never spins on the floor
  - the rules let go three steps after the shoes met the floor. The knees go on giving until the fall is over
  - a slow computer: the whole landing of the rules fell between two pictures
  - the camera is on them before the match
  - the round is won: once, before they walk back to their place. h.won: steps since the hall is theirs (view/world.ts)
  - home from a blow or a hit: softly, and longer when the take still had a way to go. Who already walks or blocks does not wait for it
  - Back to standing, walking or ducking the body moves on at once. Its first picture used to be the last one again, a standstill in the middle of the motion. Out of a block that picture stays, and out of a hit too for who stands up straight: there the body comes to rest anyway
  - Wren is already turning out of the heavy kick. Spend the faster Compass wind-up on the second half of the turn, with the hand down and the heel on time.
  - Fold directly from the current pose. A standing wind-up would first swing the rear leg out again. Spend the whole lead-in on the switch, with the original take back in charge at contact.
  - If take-off fell between pictures, start on the crouch and use the normal attack blend. Charging a full display step here would use up two ticks before the knee even lifts.
- `choose.early`: what the body already gave way while the blow stood still
- `HOMING`: somebody ducks or gets up on the way home
- `ROLL`: steps a body takes to roll from the back to the belly
- `lying`: how a scene left a body on the floor: with the head to the other one (or across), or with the feet
- `landing`: a jump whose blow is over and that nobody turned into a dive, and how many steps are left until the floor

## src/anim/mocap/feet.ts

- Sets the feet on the floor. A take was performed by somebody with other legs, so on our fighters the soles hover or sink by a few centimetres. Every take is read once: when does a foot really stand (low and still), and how high is its sole then. That error goes away, and on the way from one stand to the next it fades from one error to the other, so a step keeps its shape. While the game runs hip, knee and ankle bring the sole to the height that was found.
- `SIDES`: a foot let go makes seven eighths of its way back in ten steps, and none is held further than MOST metres from its take
- `Feet.constructor.F`: six points of the sole in the resting body, whose soles lie at height 0: heel, ball and tip, inside and outside
- `Feet.constructor`: what was found, per take: played once, played round
- `Feet.constructor.held`: see hold()
- `Feet.steps`: for every picture of a take and both feet: how far the sole is off (metres), and how firmly the foot stands (0..1)
- `Feet.steps.least`: it stands when a low point of it neither slides nor rises. 30 pictures a second
- `Feet.steps.dx`: The next lap starts one stride further along the floor. Compare neighbours in the same space as Player.sample, even when the rear foot spans the seam.
- `Feet.read`: between two pictures: [left off, right off, left firm, right firm]
- `Feet.plant`: foot: what read() gives, k: how much of it is done. Lying and flying bodies keep their legs
- `Feet.plant.high`: where it should be after all. The last step to the floor is round, and nothing goes through it
- `Feet.plant.sink`: what both feet have in common the whole body does. A leg that is too short for its place pulls the hips down a little
- `Feet.hold`: A foot that stands keeps its place on the floor. Two things carry it along: a take of somebody with other legs, and one take that melts into the next. Every picture the way of the points that touch the floor is taken back, and once the foot lifts it returns to where the take has it. A foot that changes its place in a hurry is picked up for it. on: how much of it is done, 0 lets go. df: steps since the last picture. A body that leaps has been cut to another place
- `Feet.hold.A`: a leg that would have to be longer than it is drags the foot along, and the sole stays down
- `Feet.bend`:
  - the ankle goes down by d metres and x, z over the floor, the knee keeps its direction and the foot keeps its turn
  - a knee never snaps straight: near its full length the leg gives in softly, and where nothing is asked the ankle stays exactly where it is
- `Feet.bend.g`: in a leg that is almost straight a millimetre decides where the knee points, and it would flip from one picture to the next: there it goes by its hinge, and never backwards

## src/anim/mocap/home.ts

- `HOME`: The way home from a blow. The rules often end a blow while the limb is still in the air: a leg folded fast, hung there for the slow rest of its take and was pulled into the stance only afterwards, two motions instead of one. So the body leaves the take while the limb is still on its way, and flows into the stance with the speed it has: up once, down once. fighter: { clip: [[step of the blow at which it leaves the take, steps into the stance, moment of the stance it goes to], the same for somebody who holds down, null: no better way than the take itself] }. Made by tools/anim/homes.ts, run it again when the keys of a blow or a stance change (score.ts)

## src/anim/mocap/joints.ts

- `SIDED`: The parts of a body: the names the game uses and the joints of a recorded fighter.

## src/anim/mocap/low.ts

- A standing take, done deep in the knees: the hips come down, both feet stay where they were performed, the knees open the way the feet point (over a foot in the air the way they were performed), the back leans in, and head and arms are turned back so that the eyes and the guard stay up. Works on every picture once, when the takes are loaded.
- `low`:
  - top: height of the crown in metres, tilt: degrees the hips lean in, bow: degrees the back adds, back: metres the hips go back, arms: how much of the leaning the arms undo
  - a body without whole legs stays as it is
- `low.pose.way`: two bones between hip and ankle. When the shin leans too far over the foot, the heel comes up and the ball stays
- `low.pose.high`: a foot that kicks points up and round, and the knee would swing with it. Its own front, and that of the shin, say where it was
- `low.a`: how far the hips have to come down for the crown to be where it should

## src/anim/mocap/later.ts

- `later`: a list of things by name, each made when somebody asks for it for the first time, and kept. A name that is not there gives nothing, as in any other list.

## src/anim/mocap/pack.ts

A pack must identify itself with TAKE and match the joints in the body. Joint order may differ. Constant rotations address unique indices in that joint list.

- `ONE`: Recorded takes as one small file: turns as 16 bit numbers, joints that stand still only once. pack() is used by dev/pack.html, unpack() by the game. The file: 4 letters TAKE, length of the head, the head as JSON { joints, takes: [{ name, n, still }] }, then for every take its hips (float) and turns.
- `unpack`: joints: the names of the body in its own order. A joint the file does not know keeps the turn it rests in. The whole file is measured at once, so a short one still fails while loading. The turns of a take are only worked out when somebody plays it: a fighter brings about 65 takes and 6,400 pictures, and standing in the lobby needs one
- `turns`: the turns of one take for every joint of the body, each of length one

## src/anim/mocap/player.ts

- `Player.clips`: a clip is prepared (arms, legs, crouch, way over the floor) when it is played for the first time. All of them together with unpacking kept a slow phone busy for .16 s before anybody stood there
- `Player.ripen`: works out what nobody has asked for yet, one take or one clip per step, so that no blow has to wait for its own. `createDressing` does it once the fighter stands there
- Plays recorded takes exactly as they were performed: any take at any time, one melting into the next with the speed it had. The place in the ring belongs to the rules: a take gives its way over the floor to them (see way.ts) and keeps only the sway around it.
- `TRAIL`: limbs of a body that flies: [bone, the bone it points to, how far it follows the wind, in radians]. Left and right differ, nobody flies like a mirror
- `PUNCH`: recordings of blows with the bare hand. Not everybody closed the hand for them, so the player does it
- `SPRINGS`: springs on top of the pose: what a blow does to both. part: [bones that share it, stiffness, damping] per step of the rules
- `LOOSE`: A body never arrives all at once: the hips lead, chest, head, arms and hands come after them, one behind the other, and settle a little later (docs/MOCAP.md). [part of the name, group, how much longer this bone melts from one take into the next, how many steps it trails behind its own motion, and how many behind the turning of the chest]
- `CALM`: Out fast, home slowly. A blow is played twice as fast as it was performed so that it lands when the rules say so, but its way home needs no hurry: after the contact the take runs at CALM pictures per step, and what is missing at the end of the rules is the start of the way into the stance (choose.ts melts it longer). Before, the arm went home as fast as it came, and that looked like a cut film
- `HEFT`: the weight of the trunk: it wants to go on when the feet stop and stays behind when they start. Degrees per step for one metre a second, stiffness and damping per step, and the most of it
- `DRAG`: the spring behind the trailing: stiffness per step, damping (below 1 it swings past and comes back), and the most it may bend a joint, in radians
- `Player.constructor`: bones: [{ name, up, p, q }] of the resting body (places and turns in the world), takes: from takes.ts, score: clip name -> how to play it
- `Player.constructor.lane`: metres to one side at which this body stands in a fight, not in a scene (apart.ts)
- `Player.constructor.tempo`: groups: 0 trunk, 1 head, 2 left arm, 3 right arm. loose: how freely each one trails right now
- `Player.take`: a name that ends with ~ is that take in a mirror, made once. a pack that lacks a take keeps the game going: the fighter stands in his stance for so long, and the console says which take to add
- `Player.prepare`: a blow on the ground whose way belongs to the body: only the last stretch, after the limb was out
- `Player.closed`:
  - the picture in which each hand is closed most, over all blows: Map of finger -> its turn in the hand
  - the thumb lies across the fingers: its root turns until the tip rests on the middle one
- `Player.closed.way`: where nobody closed it to the end: every joint goes on round its own axis, the tip of the thumb round the one of the joint before it
- `Player.kick`: a knock in degrees: [turn, lean back or forward, tilt], root in metres. The springs bring it back
- `Player.brace`: A block folds both elbows in. A parry sweeps the lead hand across the blow.
- `Player.slow`: how much longer this bone melts than the hips. What strikes comes on time
- `Player.slow.name`: Keep more of the hip flexion than the bend at the knee as the foot descends.
- `Player.trails.free`: how much each group may trail, or null in a scene, where every contact is planned
- `Player.weigh`: speed: metres a second toward the other one, by the rules
- `Player.sample`: one picture of a take. Four neighbours, so that slow motion stays round. loop: the last picture is the first one again
- `Player.sample.a`: a walk ends further on than it began: a neighbour from the next round stands one whole way ahead
- `Player.picture`: the picture of a clip at rule time t
- `Player.read`: the pose of a clip, without the way over the floor
- `Player.stoop`: the blow that is under way has to land `deep` metres lower, in n steps: the hips sink, and the back (or the leg that kicks) tilts for the rest
- `Player.stand`: a pose goes to its place in a scene (see cinema/takes.ts)
- `Player.play`:
  - name: clip, t: steps of the rules since it began, key: a new value starts something new, blend: steps to melt out of the old pose, df: steps since the last picture y: height of the rules. how: 'floor' the take knows its height, 'air' the hips fly, 'low' the lowest part of the body is at y
  - thrown off the feet: the hips leave from where they are and come down on the curve of a thing that falls (score.ts, fall)
  - A picture spanning contact can have df = 0 for hit stop. Finish the wind-up on that picture.
- `Player.show`: a pose that was kept (src/cinema/again.ts): places and turns of all bones between two pictures. The clip that runs here knows nothing of it and goes on afterwards
- `Player.solve`:
  - places and turns of all bones. The springs and the eyes come on top here, so the next clip does not start from them
  - the hand that strikes is closed
  - how the chest turned in this picture. A jump to another place is no motion
  - a foot that sinks a little is lifted by its own leg
- `Player.solve.c`: below 0 around z: forward
- `Player.lies`: how high the hips are when the body of the last picture of a clip lies on the floor
- `Player.flip`: the fighter turned round: the same pose told from the other side, so that the turn itself can be seen
- `log`: the turn from b to a as one arrow, written into o
- `exp`: the turn of an arrow on top of B, written into o

## src/anim/mocap/rig.ts

- The pose of a recorded fighter in the words of the game: bones by their names, arms measured from hanging down. Scenes use it to let hands and feet reach a place.
- `MocapRig.open`: open: read the pose of this picture, close: give the changed one back

## src/anim/mocap/sample.ts

Rotations stay on the same quaternion hemisphere between samples. The player uses the interpolated pose for drawing while the simulation keeps its own tick count.

## src/anim/mocap/grip.ts

The grip follows the selected hand during a recorded move.

## src/anim/mocap/base-score.ts

Mako and Sable share cue definitions with the other recorded fighters through the base score.

## src/anim/mocap/score.ts

- `DEEP`: Which recorded take belongs to which move, and which picture of it to which step of the rules. keys: [[step of the rules (60 a second), picture of the take (30 a second)], ...] loop: goes round swing: [a, b, steps] breathes between two pictures go: the way over the floor is taken out, the rules do the travelling, 'home': only what is left of it at the end, a lunge there and back stays how: 'air' the hips fly, 'low' the lowest part of the body lies at the height of the rules rise: [[step, metres], ...] how much higher than the rules say a flying body is drawn strikes: the parts that hit each: [[...], ...] the same for every blow of its own, when the other leg stands tilt: degrees the whole body leans forward fall: the hips of a flying body come down on the curve of a thing that falls, from where they were to where they lie. Without it a leg that still hangs down holds the body up, and when it swings away the body drops roll: how fast a turned body comes back flat, a share per step tip: [[step, degrees], ...] how far a flying body has turned, below 0 over its back drag: arms and legs trail behind the way it flies blend: steps to enter the recording, including the first picture. settle: steps back to stance or a stride after getting up afterRise, afterLow, afterSweep, afterJump: earliest take picture when the wind-up starts from that pose recover: step to start settling into the stance when the grab found nobody turn: [[picture, degrees], ...] the whole body turned round on its spot, for a take that travels to one side. 90: what went to the own left goes ahead legs: { take, keys, on: [[step, share], ...] } hips and legs of another take, for a run with the arms out shock: a blow into the floor, its spark flies at the foot of the other one that stands nearer, not under the middle of the body stiff: 0 to 1, how much of the bend of the toes is taken out, for a boot on the foot of a take that was performed barefoot low: a standing take done deep in the knees (low.ts), as low as the rules think the crouching body is
- `GUARD`: Both wrists cover the face at frames 6–7. The rest of this take is a deep backward dodge that pulls the guard away from the incoming strike.
- `squat`: the shoes leave the floor in picture 22 and touch it again in 41.7. The game leaves and meets it there too, with the hips as high as they were in the recording (rise), so nothing hangs and nothing drops
- `land`: at the speed of the fall into the knees, then held low for a moment. The way up belongs to the stance (choose.ts)
- `reach`: out of a kick in the air: the legs look for the floor. Steps before it meets them, backwards
- `hitHigh`: hits: from the first picture that shows the blow, over the farthest one, to the last
- `riseFront`: from the belly: hands down, a knee under the body, up. The take rests on that knee for a second, that part goes by in five steps
- `enter`: what they do before the match, when the camera is on them and no entrance scene runs
- `won`:
  - won: what the winner of a round does, stay: the steps between which the winner of a match goes on breathing when no win scene runs. She bows to the one on the floor
  - he beats his chest
- `bS`:
  - down into herself, and out of the ashes with the right hand already over her head. In between nobody sees her
  - the front arm goes out with the bow, the other hand stays at her chin with the string: deep in the knees, so that the arrow leaves close over the floor
  - for the second arrow she stands up (view/skills.ts)
  - he closes his guard and hardens. From the step the stone stands on he is out of it: bSgo, see view/skills.ts
- `hop`: off the one she has just kicked, over backwards
- `jA`: the first five pictures of her flying kick are a knee driven forward: the leg opens only after them. She has no take called flying_knee, that one is his
- Two more fighters with takes of their own. What is not here is that of their style
- she never stands still: the stance is the swing of the ginga itself, and all her kicks were recorded out of it
- `dA`: Return the kicking leg under her during recovery, before she can start the next jab.
- `rise`: Fold the knees from the actual fall, drive both feet through the kick and ease into the first step.
- `fS`:
  - both of these leave the floor by themselves: the rise is the way of her hips in the take
  - up with both feet, down on his back, and up again
  - a cartwheel goes sideways: she turns her left side to the other one and wheels over them
- `G`: Meet the paired slam at picture 134 in its own facing (recorded_mako.ts). A miss draws both arms back.

## src/anim/mocap/takes.ts

- Reads recorded takes out of a file: every bone, 30 pictures a second, hips in metres in the axes of a fighter (+x forward, +y up, +z own right).
- `narrow`: the same take with smaller steps: every picture goes part of the way back to the first one
- `legs`: the legs of another performer under this body: hips, legs and the height of the hips come from `other`, everything above the hips keeps the turn it was performed with. pic(i): the picture of the other take that goes with picture i, on(i): how much of it, 0 to 1
- `stiff`: performed with bare feet, danced in boots: the sole bends less. k: how much of the bend is gone
- `mirrored`: the same take in a mirror that stands along the way ahead: the left side does what the right one did. A throw can turn its other side to the camera, and it is still what was recorded
- `readTakes`: clips: animations of the file. holder: the matrix the hips hang under. index: bone name -> number, rest: local turns of the resting body

## src/anim/mocap/way.ts

- Time and way of a take. curve: from steps of the rules to pictures of the take, round and never backwards. wayOf: how far the hips travel over the floor.
- `curve`: keys: [[step, picture], ...]. Monotone cubic, so the speed changes softly at every key
- `soft`: path of the hips in a take, softened, so that small sway stays with the body and only the real way is taken out
- `wayOf`: at(picture): [forward, sideways] in metres that belong to the rules and not to the picture. A take that stays on the spot keeps all of its sway long: the whole way, steps: forward way per step of the rules, for the table of the rules go: true takes the whole way out, 'home' only what is left of it at the end: a lunge there and back stays with the body, and so do the feet on the floor

## src/anim/rig.ts

- From an animator's description of a pose to a place and turn for every bone. Space: x is forward (toward the opponent), y up, z toward the camera. Angles in degrees, lengths in metres.

### Hands: shapes from the clip library (src/anim/hands.ts), mixed by weight. The names on the left are the ones an animator writes

- `shapeOf`: joint k of the hand for the weights w
- `write`: Shorthand an animator writes: root: [x, y, z] turn: [yaw (toward camera), lean forward, tilt] waist/chest/head: [turn, lean, tilt] aR / aL: [reach 0..1, up, toward camera, elbow (0 down, 90 out)] hR / hL: ['fist', twist, flex, bend sideways] pR / pL: [x, z, toes toward camera, height, heel up, knee out] planted kR / kL: [reach, up, toward camera, foot pointed, knee out] kick stand: the foot is planted, and kR / kL only say from where a leg in the air came down to it
- `Rig.constructor.toe`: ankle height when standing
- `Rig.child`: place a bone on its parent, turned by `local`
- `Rig.solve.hips`: turned toward the camera first, then leaned in the plane of the fight
- `Rig.solve`: planted feet first: the hips come down when a leg would have to stretch
- `Rig.solve.bend`: spine: turns are shared out, leans happen in the plane of the fight
- `Rig.solve.nk`: the head looks where it is told, whatever the shoulders do: hy 0 = at the opponent
- `Rig.solve.frame`: limbs aim in the frame of the whole figure, so a somersault carries them along

### Arm

- `Rig.solve`: the shoulder rises with the arm and follows a long reach, and the collar bone turns with it
- `Rig.solve.A`: more than 1: the arm is drawn a little longer for a moment, the eye reads it as speed

### Leg

- `Rig.solve.lift`: toes stay flat on the floor while the heel rises
- `Rig.leg`: A leg is told in two ways: by the place of a planted foot, or by the direction of a free leg. The one that is not in use is stale. This reads both from the pose that is drawn, so a foot that leaves the floor or comes back to it starts from where it is. v: that pose. Returns [reach, up, toward camera, x, y, z]
- `Rig.at`: the middle of something, for hits, trails and tests

## src/anim/roam/gait.ts

- How somebody stands, walks, runs and dances while nobody fights. One pose for every body: turns away from the T pose, so each skeleton wears it with its own lengths (wear).
- `CALM`: speeds in heights of the hips a second: up to CALM it is a walk, at FAST a full run. BEND keeps the steps of the speeds between them quick instead of long
- `PASS`: the first step begins where one leg swings past the other
- `GRIP`: Halfway between a walk and a run the legs swing further than either recording went. So much longer is a round then, for every tenth of running: measured at the foot that stands
- `Gait.step`: speed: metres a second, leg: height of the hips in metres, turn: radians a second to the left
- `Gait.step.lean`: the body leans into a start and out of a stop, and to the inner side of a turn
- `Wardrobe`: what a skeleton has to know to wear a gait. bones: [{ up, at }] with the parent and the place of every joint in the T pose, in metres. name(i): the name the game has for it, or nothing. home(i): turn that brings the resting bone into the T pose. t(i): from the parent to this joint, seen from the resting parent
- `Wardrobe.low`: the lowest point of both soles
- `Wardrobe.wear`:
  - P, D: places and turns (away from the T pose) of all joints as they are now. They become the gait, as far as w says: 0 not at all, 1 altogether
  - hers are other legs than those that were recorded: the soles say how high the hips are
- `mocapWardrobe`: a recorded fighter: every bone rests in the T pose
- `rigWardrobe`:
  - the free bodies rest with hanging arms. hang: from hanging to the T pose, for everything below the shoulder
  - rig: { p, q } as src/anim/rig.ts solves it

## src/anim/roam/stand.ts

- Fit the breathing loop once per body, before it is blended into a stride. The recording faces +X, with +Z on the right. Each rig has its own hip sockets, boot angle and leg lengths. Rotations here are world rest deltas.
- `fitStand.ankle`: Left slightly ahead, weight between the heels. Keep the toes pointing with the knees even on a model bound with its feet turned out.
- `fitStand.height`: One pelvis height satisfies both legs. Leave the knees soft and preserve a little of the recorded vertical weight shift.

## src/anim/roam/strides.ts

- `BONES`: Turns away from the T pose, four numbers a bone, 32767 is 1. hip: ahead, height, to the right and how far the soles are above the floor, in heights of the hips. way: how far one round goes, in the same measure

## src/anim/sable.ts

- `back`: How Sable moves: fast and upright, light on the balls of her feet, kicks first, every blow ends in a clean line. Keys: [frame, what changes, how it arrives]. Blows land on the frames written in sim/moves.ts.
- `lying`: flat on the back, face to the sky: the whole figure tips over backwards
- `walk`: a walk that crosses the feet: s is the length of one ground contact in metres, T the frames of a whole cycle
- `idle`: two light bounces that are not alike, then the weight goes back
- `jumpN`: jumps run on the height of the arc: 0 take-off, 50 the top, 100 about to land

## src/anim/sable_attacks.ts

- `bS`: folds up until the ash has taken her (12), stands over the other one when it lets go of her (30), and cuts down (37)

## src/anim/sable_reactions.ts

### Being hit: frame 0 is the blow itself, held during the hit stop

- `float`: in the air on the way up, over and down. 0 just hit, 50 the top, 100 about to touch the floor
- `floatDown`: knocked straight down

## src/anim/stride.ts

- `WALL`: A body that flies into the wall: so many steps until it is upright, and so much lower it is drawn then. The rules count the height of a lying body, and the hips of one that stands are that much higher over the same point. So they are level when it hits, and level again when it lets go and lies in the air
- `walkDistance`: A picture can span several simulation ticks or only part of one. Count the ground actually covered between pictures, including the first step from rest.

## src/anim/mocap/carry.ts

- `carryOn`: a swing Grok caught drifts on for at most 2.5 steps. Held completely still it looked frozen; with 10 steps the attacker drew back and the answer missed by 8 to 9 cm.
- `slipped`: the limb of a caught blow passes beside Grok, and his answer aims at the trunk. While that limb held both bodies apart, a knee once stopped 36 cm short.
- `chained`: during Grok's super the foe reacts with the head. Doubled over, the foe made Grok stoop 20 cm for the rest of the chain. `bowOf` limits that stoop to 10 cm.
- `lastBlow`, `reels`: the last blow of Grok's super aims past the arms (`ARMS`) at the trunk, and while the fight stands still the foe only gives way a little on their feet. Before, the foe was thrown flat inside the stop and the frozen picture showed the foot 10 cm short of Mako.
- `drawn`: a foe that `draws` in `src/sim/lesson.ts` pulls down gets up over the last nine steps of the wind-up. Before, they hung flat in the air and stood in the next picture.

## src/anim/mocap/grok-score.ts

- `GROK_SCORE`: `rHop` with `rLow` and `T4` with `T5` each share one take, so the second move goes on where the first one ends. `Aim.path` respects `near` for Grok's drives: without it the push kick was aimed past the foe and stopped 14 cm short.
- `gait`: where a walk of one's own begins and how its phase turns round. Grok's two walks share one path of the feet, 0.8 m a cycle, the backward one played in reverse, so a change of direction keeps the standing foot. With the shared offset his ankles were 24 cm off on average. Without `gait` nothing changes.
- `jumpN`: Grok jumps and lands in his own stance with the guard up. `g_jump` keeps the frames of `jump_place`. `jA` and `jB` keep the legs of the shared takes and calmer arms.

## src/anim/mocap/settle.ts

- `Settle`: when Grok starts or stops walking, a foot that has to travel more than 5 cm into the next pose is lifted up to 7 cm on the way. Over the measured walk the feet slid 156 cm before and 49 cm with this and `gait`; in quick changes of direction 238 and 30 cm.

## src/anim/mocap/steady.ts

- `steady` on the idle cue marks a fighter whose takes share one stance. Grok's feet stand on the same two spots at both ends of every move made in place, and a foot that has to travel takes one step. Before, each foot of his stance turned by 20 degrees and the toes wandered 7 cm: 20 cm of travel a second while standing, where Mako has 1.5.
- `calmed`: Grok keeps 60 % of the trailing of head and arms. A machine follows through less than a body.
- `Footing`: the rules carry a fighter forward during a blow, 20 cm in a jab, and the whole body slid along. A planted foot now stays on its spot and steps after the body once it is 8 cm behind, one foot at a time. It runs after `stand` in `src/view/world.ts`, because only there the final place of the body is known. Walking and dashing are left alone, and moves with `go: true` go through `lunge`. In a kick the kicking leg is free and the other one does not hop after the body, because holding the kicking foot back made the knee snap. Over 44 measured moves the toes slid 72 m before and 36 m now, and the summed peak jolts fell from 369 to 327. In three fights the sliding fell by 38 %.
- `brake`: after a dash or a walk the legs keep 30 % of their speed on the way into the stance. With all of it the front foot swung 20 cm past its spot and came back.
- `Footing.anchored`: a scene with only one actor put the body where its hips were, so every step of the hips counted twice and the feet slid. Grok's planted scenes keep the body on the spot of the scene, where camera and effects expect it.

## src/anim/mocap/lunge.ts

- `lunge`: in a move with `go: true` the rules carry Grok faster than his take walks, up to 6 m/s in the spin kick, and the supporting foot slid 1.6 m. A foot on the floor now stays where it is. When it would be dragged faster than 3.5 cm a step, or is 20 cm behind, it lifts up to 8.5 cm, travels with the body and comes down once it has slowed. It is held again only after it has landed, or a foot touching down at speed was torn back and the knee snapped.
- `reach`: a held foot is never further away than the leg is long.
- `Footing.wide`: on from the first such move until he does something else than attack or stand. Back in the stance the feet step home one at a time. The same rule for walking, turning and guarding cut sliding there too but raised the jolts by a third to three quarters, so those are left out.
- Measured sliding of the toes: spin kick 175 to 4 cm, axe kick 165 to 10 cm, super 301 to 22 cm, all 45 moves 36 to 19 m, three fights 76 to 59 m. The peak jolts stayed the same and every blow lands where it did.
- `calm` in `src/view/world.ts`: going into and out of the flash of a super Grok's body is not carried by its hips, which threw him 14 cm.
