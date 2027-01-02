# Sound and music

You make everything one hears: `src/audio/`, `public/audio/`, `tools/audio/`, with the calls listed in `docs/PLAN.md` under Sound. It listens to the events in `src/events.ts`. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.

- **Hits you feel:** air of the limb, contact (skin, leather or steel, by fighter and place), bone or crack for heavy ones, a deep body, the tail of the hall. Light, solid, heavy, crushing, blocked and parried are clearly different; at least six variations each. The loudest moment is a crushing blow, and everything else steps back for it.
- **Bodies:** steps by weight and floor (steel plate, puddle, grate), boots, falls, slams, wall, the chain, the blades.
- **Voices, all of them American:** effort, pain, shouts and breath for both fighters, and a deep announcer for round one, two, final round, fight, knock-out, perfect, time, the finisher call ("Last rites") and the names of the finishers. Freely licensed recordings (CC0, CC-BY) or an open speech engine you can run (Kokoro: only the American voices `am_*` and `af_*`; check the licence of engine and voice), then pitch, body, hall and saturation until it sounds like a big game. A cheap robot voice is worse than none.
- **The place:** a working foundry (furnace, distant hammers, chains, steam, rain on the roof) and a crowd that lives: murmur, cheers and gasps by what happens, a chant when a fighter is nearly down.
- **Music:** our own, percussion-led, dark, physical, modern; menu, a fight piece in layers that rise with the match, hits for knock-out and finisher, one short victory piece. Seamless loops.
- **Slow motion** bends the world down in pitch and dulls it; hit stop holds the breath; supers and finishers have their own designed sound on the named cues.
- **Mix:** groups (hits, voices, crowd, place, music) with separate volumes, ducking, a limiter, nothing ever distorts, pleasant on small laptop speakers and phones and deep on headphones. Left and right follow the fight.
- Under 8.5 MB for the first load (a fighter's own voice comes later, about 100 KB), a format every current browser plays (Safari on phones too), decoded behind the loading picture, no hitch during a fight. Silent until the first key, click or touch; quiet when the player leaves the page; `?muted` stays silent.
- You cannot hear, so measure like an engineer: spectrograms (look at them), loudness in LUFS, peaks, attack, decay, similarity between variations, loop seams. Check every file for clicks, noise, clipping and thin sound.
- **Check** in `dev/audio.html` with every sound on a key, plus `renderMatch(seed or replay) -> wav` in step with the pictures, for the trailer.
