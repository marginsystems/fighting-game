# How the sound is made

Everything one hears is written by the scripts in this folder, from free recordings and from nothing. The game only gets the packed result in `public/audio/`.

```
pip install numpy scipy soundfile pyloudnorm matplotlib
python hits.py && python bodies.py && python place.py && python ui.py      finished sounds as wav files in work/out/
python voices_engine.py <model folder>                                     raw takes of an open speech engine, slow, in a Python of its own, only needed once
python voices.py                                                           the announcer, Mako and Sable
python crowd.py && python scenes.py                                        the workers on the walkways (they call the names from those takes), supers and finishers
python check.py hits --like --sheet work/hits.png                          numbers, how much takes differ, pictures
python pack.py                                                             public/audio/*.webm and bank.json
python shrine.py                                                           the Shrine: place_shrine*.webm and shrine.json, read on top of bank.json
python grok.py                                                             the announcer's lines for Grok: voice_grok1.webm, added to bank.json
python wear.py                                                             what each fighter wears when a blow meets it: wear1.webm, added to bank.json
python roster.py                                                           voices of Flint, Bram, Vesper, Wren and Dawn Mage (cast.json) and the announcer's lines for them (voice_calls1.webm, added to bank.json)
python sources.py > ../../public/audio/CREDITS.md                          who recorded what
node render.ts work/match.wav --seed 1 --seconds 60                       a demo match as a file, in step with the pictures
python mixcheck.py work/match.wav                                          loudness and peaks of the mix, also as a small speaker plays it
```

The names a scene can send as `cue` stand at the top of `src/audio/scene.ts`, each one is on a key in `dev/audio.html`.

`AUDIO_WORK` moves the work folder, `CHROME` names the browser for `render.ts`. `dev/audio.html` has every sound on a key.
