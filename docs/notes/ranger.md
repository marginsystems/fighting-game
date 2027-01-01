# Notes on ranger

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## ranger/blow.ts

- The weight behind Dawn Mage's punches, where they land, and what a blow does to her. Only looks: the match has already decided who is hit. Local space of her rig: +X to the opponent, Y up, +Z her right. Angles in degrees, lengths in metres.
- `BEHIND`: How the body stands behind the fist at contact. yaw: turn of the shoulders, minus brings the left one forward. lean: forward. go: hips forward and up. reach: how much of the arm is stretched, 0 for a bent blow. wind: share of all this she first goes the other way after: once the body has let go of the fist it swings on. yaw, lean: of the shoulders, sweep, rise: of the hand, across her and upwards. rest: share of the way back that the body takes, a jab snaps
- `HOLD`: steps the body stays behind the fist after contact
- `strikes`: the joints that hit, by the names the contact code knows
- `lead`: The step of the match that lands a blow shows the pose of the contact, not the one before it. t: what the driver counts, from 0
- `effort`: share of the whole effort at step t of a punch: below zero while she winds up, 1 at contact and a moment longer
- `still`: L, R: how far each arm is stretched. ownL, ownR: 1 while that hand goes its own way instead of turning with the trunk. The rest belongs to that hand alone
- `Weight.step`:
  - f: the fighter of the match, t: step of the move, df: steps since the last picture, real: seconds the blow stands still
  - The other hand takes over within four steps, before its punch is out. The last one is let go as slowly as the trunk comes back, so no hand is thrown.
- `Weight.step.press`: The punch goes on pressing while both stand still.
- `Weight.peak`: the same at contact, for the question where the fist will be

### Where the fist belongs on the other body. B: its balls (apart.ts) at their place, dir: the way the blow goes, y, z: where the punch comes in

- `mark`: guarded: the arms are in front, so the blow ends on them
- `raise`: g: her body at contact, B: the other one. The fist is lifted or lowered to its mark, the arm does that later in the picture

### What a blow does to her: every part is a small spring that is thrown and comes back. It moves in the freeze of the hit too, so the body gives way in the very picture of the contact

- `SPRINGS`: [turns a second, damping]
- `high`: lean and headLean: forward
- `Jolt.hit`:
  - how: a name above, a throw and a scene have none and go into the middle. power: about .4 for a jab to 1.4, way: 1 when it comes from the front, side: 1 or -1, the way her head turns
  - A second blow throws on from where the first one left the body. It never adds up without an end.

## ranger/corner.ts

- `enter_ranger`: The lead shoulder drops into a small slip before a single shadow jab.
- `win_ranger`: Let the breath out, nod to the other corner and lift the rear fist.

## ranger/fighter.ts

- The point lights already provide directional highlights. Only add soft local scatter here, so the skin and fabric retain their detail.
- `addLight`: lit: the light of the arena she stands in, { field, steel }. worn: the numbers of every shader that reads it, so another arena can be put in (light() below)
- `lighten`: What small.ts could not know before unpacking, or could not do in an old browser
- `lighten.all`: A picture that several parts share gets the size of the one that needs most
- `createDawn`:
  - Byte buffers are cached by cast.ts. Each seat owns a fresh skeleton, textures, expression channels and secondary motion, even in mirror matches.
  - her body at the moment of contact, with the fist already as high as the place it is meant for
  - a clean blow goes to the body behind the arms, a blocked one ends on them
- `createDawn.shape`: one picture: solve the pose, stand at a place, let the blow end on the other body, then hair, cloth and shadow
- `createDawn.light`: the arena around her has changed

## ranger/footwork.ts

- `FOOTWORK_SPEED`: Ranger's in-place boxing steps. The Last Rites match owns travel and facing. Foot targets in a CLIP are the balls of the feet. The held ball stays still in the world as the step removes the same metres the rules advance.
- `travel`: At tick zero the match enters dash without advancing. Following ticks use the same velocity envelope as sim/match.ts until the fighter is free again.
- `step.middle`: Keep both shoes grounded on an exact simulation tick at the transfer, so interpolating two rendered frames never lifts both shoes together. At competitive speed the forward dash spans almost a metre. Divide it at the midpoint of travel so the rear boot can catch up without forcing the solver to drop the pelvis between widely spread legs.
- `step`:
  - Stance, hand height and ball locations were fitted to the Ranger's generated jab at its guard frame. Hip and heel changes are authored.
  - The hand timing and foot timing are already expressed on the same clock.

## ranger/jumps.ts

- `fists`: How Dawn Mage leaves the floor and comes back to it, and how she gets up when she fell. The free bodies' jump begins and ends beside her own stance: she rose without bending a knee, hung over the floor with both arms up and then dropped into the crouch in two steps. Here both ends meet her guard: the feet land where they will stand. Jumps run on the height of the arc: 0 leaves the floor, 50 the top, 100 touches it. The rest runs on steps of the match.
- `touch`: touch-down: long legs, the toes first, elbows still up from the fall
- `squat`: four steps: a short give of the knees and then up through the toes, so that she already rises when the feet leave the floor
- `land`: the knees take the speed of the fall in six steps, the arms drop after the hips. The guard takes over from there
- `rise`: From her back to her feet in 32 steps: she sits up on the hand behind her, sets the front foot, folds the other leg under her and stands up over it into her guard. The borrowed one threw both legs up in a single step and stood after eleven
- `won`: The round is hers: a breath, the open hand goes up to the light and the eyes after it, the other fist comes to the hip. The hand closes, and she sinks back into her guard
- `champion`: The match is hers: the same, but the arm comes down open and she stays like that, the fist on the hip, and breathes between the last two keys
- `enter`: Before the match, with the camera on her face: she stands with a fist on the hip and looks over, draws breath, and both hands come up
- `flash`: Her super begins: the rules stand still, the camera is on her face. Both hands come together under her chin, the light grows between them, she breathes in and lifts her eyes over it. Ends where the cast begins to gather (lightning.ts)

## ranger/kicks.ts

- `lead`: Original keys adapted from two Bruce Hardcastle demonstrations. See ranger/references/reactions/credits.md and ranger/references/steps/credits.md. Time in Last Rites ticks. Match owns world travel and pauses. Planted positions mark the ball of the boot in Ranger's high guard.
- `frontKick`: Front Kick 756770, frames 112–132. The support step closes Ranger's longer stance. The knee rises first, then the boot drives forward.
- `roundKick`: Round Kick 756811, frames 154–188. Rear knee swings outside the line, right arm counterbalances and the left foot pivots on the planted ball.
- `prepareKicks`: The default clip compiles kr/kp/ky from zero when a planted leg first leaves the floor. Seed those dormant spherical targets on either side of the free swing so the IK solver blends between two plausible leg poses.

## ranger/lightning.ts

- `guard`: Compiled by Ranger's own solver. The simulation launches from between the extended open palms, while the feet keep the same ball contacts.
- `BALL`: Whoever keeps the button down through the cast (`keep`) lets go of a slow ball instead. It rises to the height of a head and floats across, so it is there to be ducked, blocked or struck: nobody can jump it. ball: any blow of the other one bursts it, and it goes out when she is struck herself. climb: how high it rises, and how fast (metres per step). sent: what it becomes when she strikes it on herself Without a bar it has to grow first: from the step on where the bolt would nearly be gone she holds it between her palms for a moment longer
- `FULL_BALL`: One bar: at once, bigger, it goes on through the first shot it meets, and its current holds whoever it catches for long enough to be struck again
- `stormbreak`: Recover 0.68 m, more than one walk step (about 0.545 m), before firing. The charged shot travels faster so it catches a moving opponent before the lead hook's stun runs out.
- `TEMPEST`: The three-bar cast has its own hit and recovery on the stage.

## ranger/mageMotion.ts

- The Lost Storm f78a9a59c, hero_mage dynamics from data/rigs.json. Bind after equipping the outfit and selecting the MageHairCollar morph. The native bones, inverse bind matrices, vertex weights and morph targets determine the anchors. These offsets are visual and never enter combat.
- `outfit`: Shorter hair, faster changes of direction and a fitted top in the ring. Retain the original profile so the adjustments are specific to this outfit.
- `createMageMotion.restore`: Restore before any skeletal retargeting so offsets cannot accumulate.
- `createMageMotion.update`: Call after retargeting and translating the character. The original solver handles pose jumps over 1.5 m. Reset on a long pause as well.

## ranger/mageRig.ts

- Map the solver's pose to the actual Dawn Mage armature. Calibration transforms supply motion only. The whole figure uses her own armature.
- `BENT`: metres: how much shorter than its full stretch a blow may land before the bodies make room (a few centimetres already bend the elbow a lot), and the air between the knuckles and the other one
- `mageRig.skull`: Head, face and hair a size smaller, around the joint on top of the neck, so she stands beside the others with their proportions. Before the hair learns its lengths.
- `mageRig.set`: Bind-relative rotations. Split bones get a midpoint on the same segment and the same twist. This keeps the fabric and skin together.
- `mageRig`: goal: where the end of the limb is at contact on its own path, home: when the blow began. to: how far beside it the mark is, off: how far beside it the limb is now, slip: what is left of an older blow
- `mageRig.ready`: Let the weight transfer under the guard while the shoe targets stay put. Hands trail the trunk by a fraction of a beat. Fade the whole layer away before the first active frame, even for a compact return jab.
- `mageRig.stance`: this driver is what fighter.ts returns, so it is her entry in the cast, where src/view/roam.ts keeps how she walks
- `mageRig.retreat`: The match moves the body back. The back foot leaves first and lands first, with the lead foot pushing off and catching up before release.
- `mageRig.turned`: Turn and lean the trunk above the hips. The arms go with it, the feet stay where they stand.
- `mageRig.bend`: The striking hand has its own way to go. After the blow it swings on, around her and with the wrist.
- `mageRig.bend.a`: The elbow comes along, so the arm keeps its bend and never folds over to the other side.
- `mageRig.solve`:
  - Two-link solve in the measured bend plane, respecting the new limb lengths.
  - Lock the ball of the shoe to the game's toe. The Mage ankle sits closer to the ball than the bare reference foot.
  - Turning the wrist moves the knuckles: twice is close enough.
  - The wrist stays in line with the forearm, wherever that points now.
- `mageRig.solve.stretch`: The learned take brings the wrist up to the line. The body and the whole length of the arm carry it through.
- `mageRig.solve.ray`: The shoulder gives the last bit.
- `mageRig.solve.line`: The knee points where the reference has it, seen from the line of its own leg. A leg that is almost straight has no say: there it points ahead.
- `mageRig.dress`: One solved pose of the reference body becomes hers. w: the weight behind a punch, jolt: what the last blow does to her
- `mageRig.HER`: Her body as the contact code sees it: places seen from where she stands, under the names it knows.
- `mageRig.pose`: First half of a picture: the pose, without the other body. dt: slowed seconds, frozen: true seconds a blow stands still
- `mageRig.pose.blow`: Where the fist or the boot will be at contact, asked once for every move.
- `mageRig.meet`: The aim is taken while she winds up, for the place where the other body will be. It is part of the blow itself: the further the limb is out, the more of it counts, so the fist arrives on its mark, and what was added is gone again when the hand is back. From the contact on nobody asks where the other one is. B: the other body at contact, x: her place then, n: steps until then. Returns how many metres she stands too close for it
- `mageRig.meet.way`: Only a nudge: a long arm that swings freely looks stronger than a fist on the very spot, and a finger's breadth of air better than a fist inside.
- `mageRig.land`: Second half: she stands at her place, and every limb goes where its aim has it.
- `mageRig.land.id`: Another blow begins, or this one is cut short: what is left of the old aim melts, nothing jumps.
- `mageRig.joints`: A picture of the fight that is kept for the replay: every joint as it was drawn, hair and cloth too, and a few places for the camera that looks for its view.
- `mageRig.show`: between two kept pictures. w: how far from a to b
- `mageRig.finish`: fitPack aliases the animator's pose. Give contact shadows separate positions so the new foot plants cannot feed back into its next blend.
- `mageRig.put.x`: where her middle stands in the ring
- `mageRig.HERS`: Every name of the free bodies has its joint of hers. The rest comes from the reference figure.
- `mageRig.where.c`: in the hall she stands anywhere and turns any way (src/view/roam.ts)

## ranger/mageWardrobe.ts

- The Lost Storm, f78a9a59c. Load the hero and her modular clothing in exactly the same bind space as src/render/{wearables,character-loader}.ts.
- `outfits`: data/base-layers.json, data/wearables.json and data/items.json. Stalker's Leggings supply the fitted shorts and closed-shoe fishnets. Only the pumps and their feet come from the separate uniform wardrobe.
- `fit`: Cloning an outfit's skeleton separately would let it lag behind the body. Translate its local joint table once and share the actual hero skeleton.
- `finish`:
  - Preserve the starter's original copper hair, eyes and face textures. Mirror the native character loader's fitted skin tint and gilt trim rules.
  - The source shadeFarNet softens the high-frequency lattice when distant.
- `finish.diamond`: The knit carries the base colour. Keep the original repeating diamond mask as a detail layer, in the same UV space.
- `loadMage`:
  - The helmet lining is an alternate fringe. Keep only the open style.
  - Preserve authored primitive names and every material on multi-part garments.

## ranger/neural/motion.ts

- `kick`:
  - Preserve the contact keys of the 3D solver. Observed 2D hip–ankle elevation and knee bend guide chamber and withdrawal only. Depth and foot rotation remain rig constraints, particularly across the pivot.
  - Trunk lean continues through contact even while the foot is pinned.
- `reaction`: Keep low and crouched hits authored. We have no comparable film for those.
- `kickTime`: Convert rules ticks into solve time. An advancing version and a normal low kick use the same leg motion with different exposure and recovery.
- `stepIn`: Step into the strike with the lead foot. Let the rear foot gather under the hips. Adapt the measured transfers to actual room and solved leg reach.

## ranger/neural/predict.ts

- Normalized image-space targets. 2D displacements have no assumed metric depth.
- `momentum`: Signed velocity along a handover divided by the average velocity required. One shared projection keeps joints together in the blend.
- `transfer.gain`: The isolated slow transfers fit their demonstration. Faster shuffles differ, so blend toward a constant transfer rate for short windows.

## ranger/ranger.ts

- `boxer`:
  - Pose extraction is the inverse of the game's bind transform. All meshes still use Last Rites' joints, materials, probe volume and live lighting.
  - createTakes measures variation in the original character's coordinates.
  - Frame skipping must never change the contact tick, including missed transitions.
- `boxer.ahead`: The picture of the contact, asked ahead of time. It touches nothing that is on its way.
- `driver.choose.hurt`: While a blow stands still the body it met already gives way. The borrowed steps are paid back afterwards, so nothing moves twice.
- `driver.choose.falls`: Struck again in the air she stays on her back.
- `driver.choose`:
  - Carry the trailing arm of the airborne kick through the start of the flip. The whole offset, including the loose joints, is gone by the strike at 11.
  - Off the floor again she lies in the air as she lay on the floor. Told by the height like the first fall, the clip went back to its middle in one step and she sat up on the way.
  - Against the wall out of the air: from lying to upright takes a moment
  - Four steps from the button to the floor: the knees bend with the first of them.
  - The match lets go three steps after the landing, the knees go on until the fall is over.
  - A slow computer: the last picture showed her in the air, the whole landing of the rules fell between two pictures.
  - The round is hers. h.won: steps since (src/view/world.ts) The camera is on her before the match
  - The close-up before her super (src/cinema/dawn.ts) ends with the storm between her hands. The cast goes on from there
- `driver.choose.y`:
  - The rules say how high she is, and that alone says how far the fall has come.
  - The legs look for the floor once the blow in the air is over.

## ranger/reactions.ts

- `guard`: Footage-guided Ranger reactions, authored in the Last Rites pose format. First eight ticks are real game time. The driver fits the tail to hit stun. The match owns knockback. These poses shift weight around the planted toes. See credits.md and observations.json for references and timing estimates.
- `pL`: These are ball targets in the fitted Ranger solver (+.005 ankle allowance).
- `take`: Every key spells out the offset in time. Avoid delaying the gloves twice with the default procedural 'react' flow. The game still adds impact springs.
- `hitHigh`: Short straight. The chin yields first, hips load slightly later.
- `hitHigh2`: Hook or a boot to the head. The chin goes, the guard comes open, the rear foot catches her a step further back and she covers up again.
- `hitMid`: Body contact at the elbow. Keep the far glove by the face as the near elbow closes, with the gaze still above the gloves.
- `hitMid2`: Heavier body contact. The pelvis gives ground before the shoulders fold over the blow, and both arms come down to where it hurt.
- `hitLow`: Game-specific deductions. Neither shot shows clear below-belt impacts.
- `loose`: How she goes down. t: 0 leaves the floor, 50 the top of the way, 100 touches the floor. In the free bodies' own falls the hips stay at standing height until the landing, so she lay in the air and dropped a metre in three pictures. Here the body sinks on the way: at 100 it is where the clip 'down' starts.
- `float`: thrown up from the front: the chin leads, the back arches, the legs come after
- `floatTrip`: the feet are taken away: low and short, the hips drop at once
- `floatSpin`: turned about her own axis by a round blow
- `floatDown`: struck from above: the head goes down, the knees give way and she sits down hard before she is on her back
- `fallOf`: Which one it is. It stays the same until she lies, also when she is struck again in the air

## ranger/rules.ts

- `strike`: The simulation knows the ticks of contact. Animation sampling never decides damage.
- `createMage`:
  - Keep the first contact sharp. Give a blocked double jab or hook enough recovery to punish, and let opponents recognise repeated jabs.
  - The down-medium is the same low kick, available in a normal string.
  - Down + meter casts an uppercut. Down + special remains the roll. Match.named and keysOf use dS+ for this input on every fighter.
  - The game records button IDs for drills, AI, audio and replays. Keep the sampled motion name separate so the two jabs remain distinct.
  - one cast, whichever of the two comes out of it
  - The inherited jumps use the free-body rig and the recorded contact heights. Keep these copies separate from Sable's unchanged tables.

## ranger/runtime/model.ts

- The only motion input at runtime is a fitted decoder. All samples use local transforms. The same routine drives the game, evaluation and pose export.

## ranger/runtime/moves.ts

- `moves`: Numeric IDs keep the first two releases' runtime API intact.

## ranger/runtime/sequence.ts

- `ease`: Durations are 60 Hz gameplay ticks. Pose generation, time and input have separate responsibilities. No button event owns the running pose clock.
- `join.newMove`: Match the actual outgoing pose. Carry the last bit of the retracting hand's motion into the start of the shorter second punch.
- `join.recovery`: Skip the part of the next wind-up already covered by the outgoing arm. A late second tap after a deeper recovery needs a longer stroke.
- `join.ref`: Quaternion differences in a common hemisphere approximate signed joint velocities over the last tick. Project them on the new wind-up.
- `join.plant`: Plant first, then unwind the shoulder into a counter.

## ranger/runtime/takes.ts

- `arm`: Forward kinematics on a single arm chain. Preparing a buffered move must never move the live skeleton, even for a single frame.
- `createTakes`:
  - Keep the actual target fixed. Alter the motion as one take with fixed endpoints and continuous timing on either side of contact.
  - Intersect the arm's reach sphere with the chosen lateral and vertical coordinates. This preserves all bone lengths, including the fingers.

## ranger/skeleton.ts

- Dawn Mage's bones. In a file of its own, because the open world needs them for everybody, and beside her motion data they would bring 6 MB along to the start of the game.
- `ratio`: The calibration includes its 1.05 scale. Fallback poses use the same limb lengths.

## ranger/small.ts

- `NEAR`: Phones and tablets draw her about 400 dots tall. Her cloth and skin came with up to 2048 dots a side, 240 MB on the card, more than four of the others. Face and hair keep theirs: the camera goes close, and cut-out edges would fray.
- `shrink`:
  - The large picture is closed at once. Left to the garbage collector, all of them lie in memory together, and iOS ends the page for it.
  - a browser that cannot do it keeps the large one
- `sizes`: How large each picture of a file has to be, before anything is unpacked. One that several parts share gets the size of the part that needs most.
- `line`: For GLTFLoader.register: every picture is unpacked alone and leaves at its final size. Without this her four files had 29 large ones open at a time.
- `smallPictures`: Safari before 17 reads pictures another way (GLTFLoader.js). There they are shrunk afterwards (fighter.ts)

## ranger/wardrobe/mageLight.ts

- `map`: Shader details from The Lost Storm's src/render/mage-appearance.ts (f78a9a59c). The Ember preset uses its original maps, without a palette override. The foundry supplies the actual lights, probes and reflections.
- `hair`: Blend the back of each strip into its neighbours at the crown. The two morphs move the tips independently of these root coordinates.
- `face`: Apply the same light ceiling to head, neck and bare panels. The gentle fill on the front of the face is anchored in model space.

## ranger/wardrobe/stormSilk.ts

- `stormSilk`: Sew the placket and sash onto the bind pose. Their edges must travel with the weighted vertices, even during a twist or a high kick.
- `stormSilk.lit`: Keep the skin hook that mageLight installed before this one (mageWardrobe.ts finish)
- `dawnPin`: A small gilt sun and blue crystal echo the ring that forms around the casting hand. Attach it to the skull, leaving the hair tips free.

## ranger/dynamics/bone-dynamics.ts

- `createBoneDynamics.step`: Verlet stores a displacement per substep. Preserve velocity in metres per second when a partial frame or a slow frame changes h.
