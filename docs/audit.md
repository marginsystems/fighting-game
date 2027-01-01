# Last Rites code audit

## Fight rules

The match class had 80 methods. A single reset assembled a fighter by assigning fields over an existing object, so `turned` and `home` could survive into another round. A fresh round now starts from one typed state. Wall correction, chip damage and the invulnerability test each have one implementation. A move's contact height used to depend on a lookup by its displayed name followed by mutation of a shared table. The simulation now builds the tables by move ID, one fighter at a time.

The free bodies keep their previous contact heights, including an absent `meet` when the free table has no height. A throw still ignores the lower bound of an invulnerability interval such as `[1, n]`. A change to that rule would affect which throws connect. Evaluate it separately with a new replay revision.

Revision 8 and the rules identifier `1xgjnpg` are unchanged. The repository checks eight Sable and Mako replay traces in [test/kits.test.ts](../test/kits.test.ts), four for the recorded cast and four for the free cast. These traces exclude moves with the `bS` prefix. Each trace compares a 16-digit hexadecimal digest from [test/trace.ts](../test/trace.ts). The test runs as part of `npm run check`.

Maintainers run a separate `golden.ts` release check outside CI. It runs 49 pairings over 677,475 steps and expects `9ade3320d965390e0655866f`. This check can catch a change in combat. It cannot detect a misplaced hand or a broken material.

## Animation and fighter rigs

Clip selection used to live in the view, although both the fighter and the cinema needed it. The animation layer now chooses a clip from fighter state. The view supplies elapsed time. Animation and the body share a skeleton contract. The rig reports a missing joint by name and no longer places the root twice or writes a discarded ankle value.

The old clip library inferred timing from the spelling of a clip. Mako and Sable now specify the timing of walks, jumps, reactions and recovery. Attacks and reactions have separate files. A resampled kick clears the previous slopes before calculating new ones. A comparison against the previous implementation covered 87 clips, 7,873 poses and 2,800 walking frames without a difference.

Recorded motion uses a shared score for the original pair. Grip selection and quaternion sampling are independent of the playback clock. The loader checks the signature, frame counts, joint names and stationary channels before it hands a take to the player. Joint order may differ between a pack and a body. Tests exercise reordering, constant rotations, interpolation and malformed data.

Dawn Mage's move numbers and step speed now belong to the simulation. Reading the moves no longer loads the pose library. Punches, rolls and slips share the decoder's frame format. The rig separates its reference pose from the live joints. Contact offsets, recoil during hit stop and gait timing remain visual. The simulation alone decides damage.

## Game flow and input

The controller used a shared collection of mutable variables for a pending opponent, the current fight and the result screen. The flow state now records which request is current. The network module owns invitations and rematches. The battle module owns introductions, the round clock, finishers and results. A canceled load cannot choose the next pair. Consumers that run before the first fight can ask for the current match without creating one.

The computer opponent used mixed arrays whose numbers could mean a weight, a distance or a level. Profiles describe those slots, the perception code tracks what the opponent has seen, and the planner chooses buttons. Reaction delays, decision order and the order of seeded random draws must stay stable. Controller taps still wait for the next simulation step. Online input keeps the same overlap and the 10,800 step limit.

Stored preferences and replay files cross a trust boundary. The readers check keys, option values, input runs and marks before playback. A tape stores the pair, options and button data. It never stores live move definitions. Revision 8 still identifies the rules. The controller subscribes to typed event payloads and the wildcard listener receives the matching event name. View and menu services expose only the operations the controller needs.

The advice listener still receives the same event subset. Forwarding the growth of a projectile could give a new coaching tip. Consider that separately so the timing of current prompts stays the same.

## View, camera and preparation

The world used to prepare fighter materials in the same module that passed a match to the camera and renderer. The world now owns the frame and the camera targets. A separate preparation queue compiles materials, warms the depth passes and restores temporary visibility and render targets when drawing fails. Texture discovery distinguishes data textures, fighter images and arena resources. A texture attached to a render target stays with that target.

The shader queue needs to call browser timers with their original receiver. The queue now uses a wrapper, and the tests exercise real Three.js meshes and materials. The startup check distinguishes erased type imports from runtime dependencies so a type alone cannot make a fighter load at the title screen.

The high quality post-processing path still requests four samples. The lighter path requests two. These are requested settings. The graphics driver determines what is available.

## Menus and fight displays

The game controller used its own description of the interface. The screen, HUD and touch factories now own their return types, and the controller imports those types. Menu actions carry the arguments for the selected command. A screen that requires a list checks for one before it changes focus.

One module used to position text, animate sheets, show moves, track a training combo and run the finisher countdown. The text placement code now restores hidden elements even if measurement fails. Sheets own their entry and exit animations, the move list owns its scroll position, and panels own training and finisher feedback. The screen controller still routes focus and back actions. Keyboard, gamepad and touch share the same menu commands.

## Sound and offline playback

The mixer, arena ambience and announcer used unrelated descriptions of a playing sound. The mixer now owns each handle and its timing. Sound events pair the event name with its payload. The bank reader validates file metadata, optional exclusions and sample slices before it queues any decoding. Impact sounds share one table of surfaces, armour and hit strengths.

The browser used to carry helpers that constructed a game to produce a soundtrack. The offline renderer now lives in `dev/audio`. It uses the same combat clock with a silent controller and stand-in bodies. The real-time mixer has no runtime dependency on the game controller. A shared seeded generator still permits zero for audio, while the fighter and stage callers keep their existing seed defaults.

## Cinematics

The scene controller used to build props, install motion tracks, choose camera shots and manage the end of each sequence. The controller still owns the clock. The scene runner installs the tracks and temporarily silences offscreen effects. Entrances, victory poses and stage props now live separately. Recorded cuts, gears, furnace and breaker each own their script. The regression test for hidden effects reads all four scripts.

Actors in a scene can be animated bodies, recorded performers or stand-ins for audio. A scene that needs a particular kind checks it before using the rig. A camera can follow a fractional frame while the simulation holds a hit. The track comparison covered Last Light, Steel Mill, Furnace and Breaker without changing their sampled data.

## Bodies and materials

Free and recorded bodies each set up skinning, depth materials and shader uniforms. The common setup now lives in SkinnedBody. A joint lookup, a skin weight and a vertex index have different meanings. The slicing code keeps its planes, fragment buffers and motion separate. Copying a buffer preserves its numeric representation. The X-ray fitter and hair meshes have their own geometry code.

A recorded fighter turns in space to face left. Mirroring that body would also swap the weapon hand. Free bodies still mirror their rig. The Tomcat exercise uses the existing Mako skeleton in an isolated build. It changes a display name, which changes both kit checksums. All eight revision 8 replay traces remain the same.

## Hit effects

Creating emitters, following shots, producing impacts and moving debris used to share one long routine. A common effects context now owns the pools and random sequence. Impacts, flights and movement each consume that context. The same ordered draws matter because adding a draw for one impact changes later particles. A seeded comparison sampled 960 frames and found no difference across 82,560 checks.

## Arenas and shared data

The controller chooses an arena and the stage supplies the available machinery. A stage can omit a prop, so a scene checks for the equipment it uses. Packed textures, shader inputs, level geometry and positions each have a defined representation. The controller, camera and sound system can read the active arena without creating the renderer.

Combat and drawing now share the scalar clamp. Interpolation, easing and vector mixing live in the math library. A clamped smooth step, a cubic ease and a quintic curve still have separate names because they differ outside the unit interval or have different endpoint derivatives.

## Tests and development

Several test doubles relied on values that the game never receives. The audio fixture now includes the pack's synchronization marker and the sound monitor checks the names of the cues it plays. Flow, recorded motion and skill cases are grouped by the behavior they cover. Helpers shared by suites live outside their test entry points. The replay checks still pin the original tables and button traces.

The standalone fighter preview measured its first frame from the end of loading. When the browser supplied an earlier timestamp, facial animation ran backwards and parts of the body disappeared. The preview now bounds each step between zero and 50 milliseconds, as the game does. A still image redraws after a resize without advancing its pose. Preview shortcuts report both immediate exceptions and rejected promises.

## Loading work on a second thread

The loader asks a worker to compute letter outlines and fit bones under the skin. A type assertion used to tell the caller that a reply matched its request. Each job now carries its own argument types. The caller checks the request ID, array type, length and finite values before using a result. If the worker fails, the page can repeat the same calculation locally with the original input. The tests include reversed reply order, invalid results and a failed send.

## Visual invariants

A recorded fighter facing left turns around. A free fighter keeps the mirrored rig, and its attachments follow their own anchors. The camera may keep moving during a frozen beat. These choices are intentional. The stone shader now reads its cache key from the material that owns it.

## Tools and checks

The capture tools share browser setup and argument parsing. Asset readers check the parts of a file they use before handing them to the game. The public build runs without a private roster. Its size budget catches an accidentally bundled cast, but the release archive still needs a separate inventory check.

The project checks types, lint, source length, imports, unused code, duplication and formatting before the tests and production build. A warning from the linter fails the check. The source check rejects a plain JavaScript file or a test outside the suite. Review the choices that affect combat separately and change the replay revision if the rules change.
