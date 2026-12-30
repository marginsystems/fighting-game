# Ranger kicks

Bruce Hardcastle filmed both demonstrations for U.S. Marine Corps Training and Education Command in Quantico on June 19, 2020. DVIDS lists [Front Kick](https://www.dvidshub.net/video/756770/front-kick) (200619-M-RN637-018) and [Round Kick](https://www.dvidshub.net/video/756811/round-kick) (200619-M-RN637-034) as public domain. See the [DVIDS usage guidance](https://www.dvidshub.net/about/copyright). The appearance of U.S. Department of Defense (DoD) visual information does not imply or constitute DoD endorsement. The original recordings are excluded.

## How the movement was fitted

I compared both front and side views, then measured the side views at 24000/1001 frames per second on the 1024 × 576 sources. I measured projected landmarks with MediaPipe Pose Landmarker Full v1 (float16) and calculated knee angle, leg elevation and trunk lean on the image plane. Frame numbers are zero-based. Screen y increases downward. Visibility scores describe detector output. Single-camera angles cannot recover true depth.

* **Front Kick.** The left knee rises before the lower leg extends. Between frames 112, 118 and 123 the projected knee angle goes from 165° to 91° to 128°. The boot appears to meet the partner around frame 121. The torso leans back about 14° as the standing leg supports the kick. The game uses a short rear-foot adjustment to accommodate Ranger’s wider stance. I raised and lengthened the extension into a mid-level push and bent the knee again on recovery.
* **Round Kick.** The lead foot steps out, the right knee travels around the base leg and the right arm drops as a counterweight. The projected rear knee folds to 99° at frame 160, then the lower leg crosses the partner’s thigh at frames 164–166. Frame 167 has a left/right tracking swap and was discarded. The demonstration holds contact through roughly frame 179. I shortened the hold for play and timed the return to guard after the knee folds again. The game uses a right low round kick.

These are original keys for the Last Rites rig based on observed movement. Contact timing, target height, pivot depth and some of the weight transfer were selected for gameplay. The rig solves the joints and the match resolves hits. No network training was performed for these two clips.

| Action | Leg | Source-clip snap tick | Source-clip end tick | Reach | Contact height |
| --- | --- | ---: | ---: | ---: | ---: |
| frontKick | Left | 17 | 41 | 1.064 m | 1.031 m |
| roundKick | Right | 22 | 51 | 1.211 m | 0.607 m |

The snap and end ticks are keys in the source clip (kicks.js). The match takes its impact and total ticks from rules.js: frontKick 13 and 34, roundKick 16 and 44. The game's timeline uses 60 ticks per second. The game adds hit pause separately. Reach is the local x position of the game’s boot contact point plus its 55 mm radius, measured before opponent-specific contact correction. The game owns horizontal travel. Import KICKS and prepareKicks from kicks.js, spread KICKS into the animation library’s CLIPS, then call `prepareKicks(anim, IX)` with the channel index from rig.js before starting the first action.
