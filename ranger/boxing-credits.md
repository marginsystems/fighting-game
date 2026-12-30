# Game Dev Kits · Punch Generator 03

Dawn Mage uses the punch generator trained from random initialization on measured motion curves and our rig solver. No original videos, C3D files, performer likenesses, Mixamo animations or gait detector weights ship with the game. The movement studies below informed the timing and the pose data. No endorsement is implied.

## New measurements and adaptations

* [Hook](https://www.dvidshub.net/video/756773/hook) and [Uppercut](https://www.dvidshub.net/video/756817/uppercut), Bruce Hardcastle, U.S. Marine Corps Training and Education Command, June 19, 2020, via DVIDS. DVIDS identifies both as public domain. We measured projected wrist, elbow, heel and body movement over 59 frames of shadow boxing.
* [II MEF, MACE, All-Marine Boxing Team](https://www.dvidshub.net/video/773966/ii-mef-mace-all-marine-boxing-team-teaser), Cpl. Isaac Cantrell, via DVIDS. DVIDS identifies the video as public domain. We annotated the eye midpoint across 31 frames of a rope drill. The figure’s lower body and game timing were fitted independently.
* [Open Motion Project](https://accad.ohio-state.edu/research/motion-lab/mocap-system-and-data), ACCAD/The Ohio State University, Male 2 Martial Arts Punches, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). We selected windows of E16 Body Jab Left, E5 Hook Left and E8 Uppercut Right, converted optical markers to relative movement curves, filtered and retimed them, and fitted the result to the Ranger. E8 has two interpolated hand positions. Preserve attribution, change description and license when sharing adaptations.

## Earlier measurements and adaptations

* [Lead Hand Punch](https://www.dvidshub.net/video/756778/lead-hand-punch) and [Rear Hand Punch](https://www.dvidshub.net/video/756805/rear-hand-punch), Bruce Hardcastle, U.S. Marine Corps Training and Education Command via DVIDS, June 19, 2020. The DVIDS records identify these as public domain. We estimated 2D joints, marked extension and return, and derived relative shoulder, hip and elbow curves. See [DVIDS terms](https://www.dvidshub.net/about/copyright).
* [Boxing Heavy Bag Analysis](https://commons.wikimedia.org/wiki/File:Boxing_Heavy_Bag_Analysis.webm), UncleSamPatriot, December 4, 2023, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We decoded silently, tracked 2D landmarks, identified the repeated shot, annotated first contact, normalized projected lead-arm motion and used its timing to generate new trajectories. Keep the attribution, license and change description with adaptations.
* [Multimodal dataset of 37 Kyokushin karate athletes](https://doi.org/10.6084/m9.figshare.12315629.v1), Agnieszka Szczęsna, Monika Błaszczyszyn and Magdalena Pawlyta, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). We sampled seven trials of four adults, paired opposite-hand reaches, smoothed the hand-to-sternum distances, normalized their timing and took medians. The [companion paper](https://doi.org/10.1038/s41597-021-00801-5) describes the capture.
* The human study’s detector uses [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). Detection happened offline. No detector weights are distributed. Boxing posture was also studied visually in [PLOS ONE, figure 9](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0322490#pone-0322490-g009).

The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.

The appearance of U.S. Department of Defense (DoD) visual information does not imply or constitute DoD endorsement.

## Character and scene

The calibration rig comes from Game Dev Kits Motion QA, built with Quaternius Universal Base Characters and Modular Character Outfits Fantasy (CC0) and joint transforms from The Lost Storm. The playable model is Dawn Mage. The embedded weight file contains learned hidden layers, a mean pose trajectory and a pose basis. See the notices directory for the individual licenses.
