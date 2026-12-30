# Ranger footwork

Two camera views of a heavy bag drill in Escondido, California, on October 12, 2024 supplied the timing of the steps. DVIDS marks both videos public domain and links its [usage terms](https://www.dvidshub.net/about/copyright).

* [Advance, 21.42–22.27 s](https://www.dvidshub.net/video/940612/b-roll-mig-marine-trains-boxing-match) · Video by Lance Cpl. Fabian Ortiz, I MEF Information Group, via DVIDS. VIRIN 241012-M-AS625-1001. The nearer shoe moves left first, then the far shoe follows.
* [Retreat, 31.88–32.83 s](https://www.dvidshub.net/video/940611/b-roll-mig-marine-trains-boxing-match) · Video by Sgt. Samuel Fletcher, I MEF Information Group, via DVIDS. VIRIN 241012-M-LS844-1001. The rear shoe moves right first, then the lead shoe follows.

The appearance of U.S. Department of Defense (DoD) visual information does not imply or constitute DoD endorsement.

## Measurements

Both sources are 1920 × 1080 at 60000/1001 frames per second. The table uses zero-based frame numbers and horizontal screen coordinates in pixels. The centered orange regions were checked visually on full views and dense crops. For each shoe, we took the median x and y of the selected pixels and the 99th percentile of y as the lower edge. The median x values at three-frame intervals drive the horizontal transfers. Vertical screen motion also reflects camera perspective, so actual shoe height was fitted on the rig.

| Action | Shoe | Source frames | Horizontal change | Ranger interval at 60 Hz |
| --- | --- | --- | --- | --- |
| Advance | Lead | 1284–1311 | 1341 → 1243 px | 0–7 |
| Advance | Rear | 1305–1335 | 1574 → 1447 px | 7–15 |
| Retreat | Rear | 1911–1944 | 1685 → 1830 px | 0–8 |
| Retreat | Lead | 1938–1968 | 1377 → 1551 px | 8–15 |

Each trace was mapped to one step length. The transfer windows overlap slightly on camera. The rig separates them at the nearest simulation tick for stable support and retimes each pair to 0.25 s. At a steady pace on a clear floor, the 15-tick walk cycle covers 0.545 m forward at 2.18 m/s or 0.455 m backward at 1.82 m/s. The dashes use the same transfers with the game's velocity curves and last 13 and 16 ticks respectively. The match owns displacement. Neither step nor dash carries a strike event. These are footage-informed clips with authored hip, heel, arm and knee adjustments. The source videos and performers' images are excluded.

## Contact check

The test feeds the actual Last Rites Animator the nominal unobstructed path, with the fitted Ranger ankle height of 79.2 mm. We measured toe displacement at 30, 60, 120 and 144 Hz and rounded to the nearest millimetre. For each contiguous plant, drift is the greatest horizontal displacement of the supporting toe joint from its initial point while at or below 21 mm. Toe support is the range of the lower toe joint, which stays at 20 mm above the floor. Entry compares toes, pelvis, wrists and middle knuckles in that order to the generated guard. These measurements cover continuous footwork and unblocked dashes. Stops, incoming hits and collisions depend on the host controller.
