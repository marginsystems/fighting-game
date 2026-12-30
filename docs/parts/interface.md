# Interface

You build the **interface** in `src/ui/` (fonts in `public/fonts/`), with the calls listed in `docs/PLAN.md` under Interface: loading screen, fight display, announcements, title, fighter select, versus, pause, move list, settings, training panel, finisher prompt, result, touch controls. The working title is "Last Rites". Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.

- The look of a big modern fighting game, our own: thin, precise, neutral steel greys with one hot accent, one strong condensed typeface plus one quiet text face (open licences, files in the repo, no web requests). The fighters own the picture; the fight display is slim and calm: health with a trailing loss, meter, rounds won, time, names, combo count with damage, short calls like counter and parry. Announcements are big, cinematic and quick, made from type, light and motion, never from rings or glowing outlines.
- **The interface section of `docs/CHECKLIST.md` is your contract.** The owner has rejected big buttons with empty space, text that is not centred, cut letters, boxes around everything, dark blue, borders, pills and the look of a generated template many times. Measure insets and centring in pixels on zoomed pictures.
- **Loading:** the page opens at once on the game's own picture, exactly the view the live title scene starts on (the lead shoots it: `public/first/wide.jpg` and `public/first/tall.jpg` for the free fighters, `recorded/first/` for the recorded ones, which only the build puts in their place: `npm run dev` always shows the free pair), with a thin real progress line. The live picture fades in over it.
- The title lies over a live demo fight: a great logo made of type and a small tight menu in one column.
- Fighter select and versus: two fighters, big, name, one line, three or four honest strengths. Leave a clear middle for the real 3D bodies.
- Every change moves with a spring (real velocity and damping): one small helper, used everywhere. No control the browser draws itself. Full keyboard, gamepad and screen reader support. Focus is shown by light, weight or movement.
- Phones: stick on the left, five thumb-sized half transparent buttons on the right, clear of the safe areas, several fingers at once; in portrait, keep the stick and two rows of attack buttons below the action so you can fight upright. Everything also fits the 366 x 229 box phones get on the arcade page.
- Text sits above a moving bright picture: readable everywhere without boxes.
- `ui` gets state and sends actions through `onAction(name, data)`; it holds no game rules. Keep the calls stable, write new ones into your PR text.
- Cheap: only transforms and opacity during a fight, under 0.5 ms a picture, drawn once behind the loading picture so the first fight never stutters.
- **Check** in `dev/ui.html` over a photo-like picture: every screen at 1720 and 390 px wide, 844 x 390 and 366 x 229, and twelve pictures in a row for each transition.
