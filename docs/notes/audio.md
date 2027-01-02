# Notes on audio

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/audio/bank.ts

- Treat the response as untrusted until the file records and cue timing arrays have passed `validIndex`. A malformed optional arena bank falls back to the base bank.

- Loads the packed sounds: a few files, all at once, each tried again when a connection breaks. bank.json says where every sound lies.
- `loadBank`: rate: samples a second the sounds are kept at. small: for phones, music, beds and voices take half the memory, blows two thirds, what surrounds the fight is mixed into one channel, and one file is decoded after the other, so there is never room needed for all of them at once from: a bank that is there already. The files both of them have are taken from it and not loaded again also: the list of an arena with sounds of its own. A name that is in both comes from there, and what it has under `without` is not loaded at all. If it cannot be read, the arena sounds like the first one
- `loadBank.decoder`: an offline context may decode before the first click, and brings the sound to its own rate
- `loadBank.decode`: older Safari reads the same packets only in Apple's own box
- `loadBank.word`: when a spoken line is over and only the hall still rings
- `loadBank.d`: the tick at the head tells how far this browser's decoder shifted everything
- `narrow`: both sides of a sound in one: half the memory. The context makes the buffer, older Safari has no constructor for one
- `cut`: one sound of the bank as a buffer of its own, at the rate of the context: a hall (ConvolverNode) refuses any other, and phones keep their sounds at half of it

## src/audio/caf.ts

- `str`: Puts the Opus packets of a WebM file into a CAF file without touching them, for Safari versions that only read Opus from there.
- `toCaf.id`: WebM is a tree of: id, length, content
- `toCaf.walk`: segment, tracks, one track, cluster, group of blocks

## src/audio/conductor.ts

- Brings the parts of the sound together. Everything takes the time it happens at, so a live fight and a rendered film sound the same.
- `knows`: pace, seconds it holds, seconds to come back: as in src/game/pace.ts
- `createStageSound.arena`: another arena stands there (src/stage/choice.ts), and the desk has its sounds: one place sinks away while the next one rises. The Crossing uses a quiet crowd so stadium cheers do not play on the freight train. The music goes on
- `createStageSound.song`: with the menu piece the fight in the picture is only a backdrop: far away, and nobody announces it
- `createStageSound.menu`:
  - what menus.ts heard
  - two names fly in from both sides and meet, the announcer reads them
- `createStageSound.slow`:
  - a scene slows its picture down for long stretches. Its sound sinks only a third as far, so every blow in it keeps its edge
  - the crack of a blow that stops time stays bright
- `createStageSound.hear`:
  - The arena camera shows a fall here. Keep the gasp and music hit without calling the machine's name or starting a recorded cue plan.
  - the crack of the blow stays bright

## src/audio/crowd.ts

- `createCrowd`: Sixty workers on the walkways. They talk and wait, breathe in at a heavy blow, cheer a good turn, and beat the railings when somebody is nearly down.
- `createCrowd.update.k`: the chant builds: it begins on the beat of the music when somebody is under a third, and grows as they fall
- `createCrowd.update.share`: they call the one who is ahead by name, and "hey" while nobody is

## src/audio/fight.ts

- Blows and bodies: turns what happens in the match into layered sound. Every call takes the time `t`, so a film renders exactly like a live fight.
- `F`: where each swing is loudest
- `soundOf`: The mage shares a rules style with Sable, but has her own sound identity.
- `DUCK`: how far each group steps back for a blow, and for how long (seconds of hold, seconds to come back)
- `water`: how wet the floor is under the feet, 0 to 1. The stage lays its pools as [x, z, half its width, half its depth], in metres, and the steel around them is damp
- `createFight.cast`: what Bram tears out of the floor
- `createFight.until`: steps until a move reaches a frame. Hot moves play parts of the clip faster, a super draws breath first

### A ball of fire: gas that is lit and roars. No steel in any of it

- `createFight.gather`: it gathers between the hands until it is thrown: far away at first, open at the end. It belongs to the swing, so a blow that stops the throw ends it too begin: seconds until this one is begun, for the second arrow
- `createFight.wide`: what flies through the hall crosses more of it than a step does
- `createFight.fly`: the voice of every ball that is in the air right now. It is there as long as the rules know the ball, moves with it, and dies with it
- `createFight.met`: two of them met there, and not one alone at its end
- `createFight.air`:
  - the air of every blow of a move, so that each is loudest just before its limb lands
  - four blows like a riveting hammer: each has a knock of steel in it, whether it meets something or not
- `createFight.quiet`: Keep the knock that just landed, cancel the remaining run of steel and air.
- `createFight.grow`: the button is kept down: what crackled between the hands becomes round and begins to hum
- `createFight.block`: gas breaks on two arms: a push, a hiss, no steel
- `createFight.shot`:
  - the ball does not crack like a bolt: it is let go, and hums on its way
  - a string of fire snaps, and the arrow tears the air open
- `createFight.ko`: the cranes shake, scale and grit come down through the slow motion
- `createFight.burst`: it only goes out
- `createFight.burst.soft`: the ball: struck, met by a shot, or only gone out at the end of its way

### The skills. Ash: she goes out like a flame that is pulled off its wick, and is lit again somewhere else

- `createFight.mark`: the crane: links run down to a hand, the catch opens with a knock, something heavy tears the air, and the hall shakes
- `createFight.statue`: stone: it grates when it stands up, knocks when it is met, and rains down when it breaks
- `createFight.coals`:
  - the coals: a heel strikes them out of the steel, they rattle over it, catch with a breath and burn low until they are out
  - one breath of fire is shorter than the hot strip burns
- `createFight.steps`: the feet, from where the bodies really are. The walk clips touch down at the start and in the middle of every cycle
- `createFight.lay`: another arena has another floor

## src/audio/flock.ts

- `createFlock`: The Shrine has no spectators. What answers the fight there are its birds and leaves: they fall silent after a heavy blow, and a knockout drives them up out of the trees, as in the picture. It has the face of createCrowd, so the scenes need not know where they play.

## src/audio/heard.ts

- `heard`: What the page around the game says about its sound: the arcade sends it as soon as the page of the game has loaded. The code of the sounds comes later than that, so boot.ts listens. The arcade itself turns down what a game plays, with the same message: a sound that was built already needs nothing from here. quiet: the last word, null as long as there was none. wakers: who wants to know when the sound can be heard

## src/audio/index.ts

- Sound and music. Hears the match through the events, stays silent until the first key, click or touch, and goes quiet with the page.
- `also`: the list of the arena that stands there, when it has sounds of its own
- `load`: one decoded copy for everybody who asks, and a new try after a failure
- `other`: the sounds of another arena. What both have stays as it is, only the rest is fetched
- `guest`: on the page of the game the sounds come while the world is still being built, not after it. The arcade starts a game from its feed on a phone without sound. Unpacked the sounds are 150 MB, and Safari closes a page that grows too large. So a phone inside another page unpacks them only when that page says that they can be heard, or at the first touch when it says nothing
- `createAudio.fetchAll`: the arena may change while they come
- `createAudio.safe`: sound must never stop the game
- `createAudio.tape`: a film that is being made hears the same, by its own clock
- `createAudio.wake`: after a lost connection the next touch tries again
- `createAudio.volume`: kind: master, hits, voices, crowd, place, music. amount: 0 to 1
- `createAudio.music`: name: menu, fight, victory, or nothing for silence
- `createAudio.pause`: the pause: the game may say so, otherwise the running one is looked at
- `createAudio.slow`: pace of time from the game, 1 = normal. Without it the slow events are followed
- `createAudio.update`: once per picture: the match, for steps, music and crowd. stage may offer floor(x, z): steel, puddle, grate
- `createAudio.ahead`: Another arena. ahead: its own sounds come while it is still being built, unless nobody has heard anything yet. arena: now it stands there (src/stage/choice.ts)
- `createAudio.arena`: it sounds like the one before
- `createAudio.record`: for films made picture by picture, see record.ts. From here on everything is also written down, as loud as it was mixed, whatever the player has set
- `createAudio.early`: behind the loading picture the game plays its scenes once to itself. Nobody hears that: the flow asks for its first piece when it is ready
- `createAudio`: a finger wakes the sound only when it lifts, so listen for that here too
- `createAudio.follow`: until the game hands over the match itself, follow the running one. Pauses its rAF loop while `document.hidden`, restarts on visibility/`pageshow` (resuming `AudioContext` when unmuted), and listens for Safari's `'interrupted'` `statechange` to recover when visible and unmuted

## src/audio/menus.ts

- `OK`: What one hears of the menus. The interface does not speak about itself, so this looks at the page: the row that takes the focus, a value that changes, a screen that opens, the two names before a fight.
- `createMenus`:
  - tell(what, data): move, ok, back, look { who }, screen { name }, versus { names }
  - the interface moves the focus by itself when a screen opens: only a hand on keys, mouse, glass or pad makes a step
- `createMenus.say`: a choice is louder than the step that led to it, and nothing rattles
- `createMenus.update`: a gamepad sends nothing to the page, so it is asked once per picture

## src/audio/mixer.ts

- The desk: groups with their own volume, everything steps back for a heavy blow, slow motion bends the world down, one hall, one limiter.
- `GROUPS`: level in dB, bends in slow motion, share that goes to the hall
- `dice`: numbers that look random and are the same in every render
- `createMixer.out`: sum, glue, limiter, and a soft edge for the last half decibel
- `createMixer.pitch`: Slow the arena down in cents. The score must keep time with the beat grid.
- `createMixer`: Send the post-fader signal so volume changes and isolated recordings include the room.
- `createMixer.take`: takes come out of a bag, so the same one never returns before the others were heard
- `createMixer.swap`:
  - the sounds of another arena. What is still heard goes on, and the room around the blows changes while nothing rings in it
  - it is this room already, or again
- `createMixer.play`:
  - one sound. at: when, db: louder or softer, rate: pitch, pan: -1..1 (to: where it moves until the end), from: seconds to leave out, last: seconds it may last, take: this one and no other
  - already gone
- `createMixer.stop`: ends a sound early, softly
- `createMixer.move`: what makes the sound has moved: it goes there in the stereo field. Only for sounds that were started with `to`
- `createMixer.duck`: a group steps back to `db`, holds, and comes back. A deeper one that still runs is never cut short
- `createMixer.pace`: k: pace of time, 1 = normal. The world sinks and gets dull, the music follows less
- `createMixer.still`: while the game is paused everything but the menu lies behind glass: 7 dB down and dull above 420 Hz. Both together measure about 9 dB in the running game
- `createMixer.away`: behind the menus the fight is heard through a wall, the music is not

## src/audio/music.ts

- `BAR`:
  - Five synchronized parts: pulse, kit, bass and brass, bells and strings, double-time alarm.
  - 144 beats a minute, felt at half speed
- `RISE`: seconds the piece for a finisher climbs before it strikes
- `createMusic.begin.from`: Each section opens on the same downbeat across all five recordings.
- `createMusic.settle.at`: Answer a change of momentum on the next beat. Let the phrase finish before backing off.
- `createMusic.countdown`: A short strike on steel every half bar, doubling for the last four seconds. Schedule only the imminent beat so pausing, a KO or leaving a fight can cut it off.
- `createMusic.update`: The audio bank may finish loading after the round announcement.

## src/audio/place.ts

- Where the fight is: beds that never stop, the machines one sees, and now and then something far away, left or right. Nothing in it follows a beat.
- `FOUNDRY`: seconds between two of them (least, most), level, how far it wanders to the sides
- `HALL`: the beds lie where the stage has their machines: the gear train on the left, the furnace on the right, the rain everywhere
- `STORM`: Night Market shares the crowd, rain and wet footsteps with the hall. Leave space for the front row and the fight between distant rolls.
- `FOREST`: the Shrine: the spring falls left of the middle and turns the wheel next to it, the birds sit on the lanterns and in the trees
- `outdoors`: only the list of the Shrine has it, see bank.ts
- `createPlace.wheels`: A 12 m rail and 2.4 m axle spacing at the freight car's 24 m/s. Advance by absolute audio time to keep the spacing in offline replays.
- `createPlace.run`: plan everything that begins before `until`
- `createPlace.hush`: after a heavy blow the birds listen for a while before one of them dares again. That also ends the one that sings or is already planned
- `createPlace.machines`: the steam hammer of the stage: steam lifts it, it hangs, it falls. In the Shrine it is a stone that the wheel lifts. The blow is heard in the picture in which the ram lands. centre: where the camera looks, in metres. mine: a scene uses it and has its own sound
- `createPlace.machines.y`: from now on the one in the picture is the one that is heard
- `createPlace.rain`: the finisher that stops the rain in the air

## src/audio/record.ts

- Writes down what the page plays while somebody films it picture by picture. The clock is the time the game counts, so it does not matter how long a picture takes, and it works with ?muted too: await sound.record({ seconds: 120 }); film(60 * 40); const wav = await sound.recorded() seconds: the longest it can become. without: groups that stay silent (music, call, crowd ...), only: groups that are heard
- `createRecord.done`: as long as the pictures, `tail` seconds longer if the hall may ring on. wav: false gives the AudioBuffer

## dev/audio/render.ts

- Writes the sound of a whole match into a wav file, in step with the pictures: for the trailer and for checking.
- `renderSound`: runs `play(show, M)` against a silent film of `seconds` and returns the sound as an AudioBuffer
- `renderTape.log`: the tape of src/events.ts, [{ t, name, data }], t in seconds of the finished film
- `renderMatch`: seed: a number, the computer plays both sides. Or a fight that was played: the tape of src/game/replay.ts, or { cast, input: [[left, right], ...] } with the held buttons of every step

## src/audio/scene.ts

- Supers and finishers. A scene says what happens in the picture: events.send('cue', { name, x }), and here is how it sounds. Names, and what they do: whip a limb crosses the camera swell rises for { time } seconds (1 to 2) and ends on the blow boom a deep blow freeze time stops, rain hangs release time goes on, all drops fall heart beats until the next loud thing silence { time } seconds drops she walks through hanging rain line a thin cut cut the last quiet one open all cuts at once gore sheathe the blade is home hook the chain bites (.35 s later) drag over the floor door kicked shut blaze fire bursts out fists from inside crane lifts bell knuckles on the casting burst it breaks gears turn until they jam jam grind sparks rise the hammer goes up latch boot on the release press it lands snap a bone gives way stomp one step in the silence finger she snaps her fingers draw the blade comes out grab a hand closes wrap the chain bites leap heavy boots leave the floor air, sweep, huge what a limb moves blow as in the fight floor a body onto steel fall it drops hiss steam effort the winner's voice Other words with the same sense are understood too, also as 'scene.word'. The supers have words of their own (CUES), and follow their own clock when nobody sends them. The one who loses cries where it hurts, and the men on the walkways see it all.
- THOUSAND CUTS: she walks round him through the rain that hangs, fourteen steps. The click, and half a second later he comes apart
- the eight thin cuts belong to her walk, however the picture sends them
- BONEBREAKER: up in the air, over the knee, three bones, across the hall onto the block, and the ram
- FURNACE: the chain round an ankle, five steps to the fire, in. A hand comes out, his boot, a ton of door. Fists on the glass. The crane, a casting that rings like a bell, one finger
- INTO THE GEARS: three steps, one kick, across the hall. The wheels take a leg, pull, jam. A snap of her fingers, four teeth. She does not turn round for the boot
- the way into the ring. Her blade falls out of the light, turning; she catches it, a boot stops before the lens. He walks at the lens through the wet, steel on steel, a roar, steam left and right
- and the last pose. She throws the blade into the roof and walks, it falls into her hand. He slams his fist into his palm and behind him the forging hammer falls
- `CUES`: all that is heard at a word: [sound, { db, wait in seconds, time, ... }]. 'cuts.whip' is the word whip in the scene cuts, 'breaker.snap.3' only its third time there
- `PLANS`: the supers by their own clock, in steps of 1/60 s. Words with a dot are only needed while no picture sends them, the others are the air between the blows
- `RECORDED`: The recorded bodies (docs/MOCAP.md) play the same scenes in other steps, and mean other moments with some words: here "press" is the body on the block and "boom" the ram. plans of the supers in steps, of the finishers in seconds since they began. first: when the first blow of a finisher comes
- `PEOPLE`: who is heard at a sound of a finisher: the cry of the loser (odds, dB, dull behind steel), and the crowd
- `ENTERS`: an entrance is known by its first word
- `sense`: which of the names a word means. 'cuts.walk' is the word walk in the scene cuts
- `createScene.later`: what waits is played by update(), so nothing is left of a scene that somebody skips
- `createScene.entry`: the most exact entry that fits: this time in this scene, this word in this scene, the word itself
- `createScene.cue`:
  - twice in one picture is one sound
  - from here on the picture has the say, not the music
- `createScene.sound`: in a super the blows make their own cries
- `createScene.air`: the air of a limb: a jab, a full swing, the whole body
- `createScene.blow`: a blow as in the fight, but it stays bright while the picture slows down
- `createScene.floor`: a body onto steel, a body that drops, light feet
- `createScene.tour`: while the rain hangs her steps are all there is, and the drops she touches
- `createScene.march`: heavy boots on their way to the fire, every step as long as the one before
- `createScene.strain`: the wheels strain, a tooth goes through, a boot falls out of the dark and rolls over, one finger against the casting
- `createScene.ticks`: the casting cracks, faster and faster
- `createScene.effort`: the one who acts gives voice, and the men on the walkways
- `createScene.on`: a super or a finisher runs: the machines of the stage belong to it now. A throw leaves them alone
- `createScene.first`: seconds from the start of a finisher to its first blow, for the music
- `createScene.hear`:
  - true: this blow belongs to the scene and has its own sound
  - a word in the same picture as the start belongs to the scene
- `createScene.update`: a super follows the clock of the rules, so slow motion moves its sounds too. Without a match the event may bring one: seconds in, steps out. A finisher has a clock of its own

## dev/audio/silent.ts

- A match without a picture, for sound that is written into a file: the real rules, the real scenes with their own pace and cues, two bodies nobody draws.
- `hammer`: the steam hammer runs by itself and always the same way, so its blows come when they come in the picture. Node cannot read its numbers without help
- `quiet`: takes every call and every value, and does nothing. over: what is real all the same
- `bones`: no bones to cut: a finisher then takes its own numbers
- `silentWorld`: a world that nobody looks at
- `silentGame`:
  - read(side, match): the buttons that side holds now. tape: a fight that was played before (src/game/replay.ts), it brings its own. audio: who wants to hear how the game bends time. Comes back started
  - the game somebody plays on this page keeps its own
  - with the flow the game first plays by itself and is then given this match. Without it start() already runs this match, from "round one" on

## src/audio/voice.ts

- `CALLS`: Voices of the two fighters and the announcer. Nobody talks over themselves, a blow cuts an effort short, and everything makes room for the announcer.
- `createVoice.cry.rank`: a stronger cry replaces a weaker one
- `createVoice.cry.h`: the same fighter twice: the second one speaks lower
- `createVoice.announce.h`: a line that would talk over the next one ends first, its hall may ring on
- `createVoice.drop`: nothing more is said about the last match, a word that is on its way breaks off. Only the names of the next one may end
- `createVoice.mute`: no announcer while a menu lies over the fight
- `createVoice.names`: both names before a match, one after the other: the second begins when the word before it is over, only the hall of that one still rings
- `createVoice.posed`: the free bodies show something when they have won: his fist, the hammer and a roar, her blade that falls into her hand. The last word waits for it, and his name does not drown in the hammer
- `createVoice.hear`:
  - the music has to be back at once
  - the quiet cut hurts when it opens
  - before a finisher the next words are "Last rites"
  - the name, then the last word of the winner
- `createVoice.update`: breath between two exchanges, heavier the more they have taken

## src/audio/wav.ts

- `toWav`: An AudioBuffer as the bytes of a wav file, 16 bit.

## src/audio/machine.ts

- `hum`: Grok is a machine, so in place of Mako's grunts and cries he answers with a motor (`crane`, its pitch gliding) and with sparks. The levels were matched to Mako's cries by measurement. Blows on him ring on steel (`WEAR.grok`), and the announcer calls Grok the winner and not Mako.
- `crackle`: the sparks are cut above 6.5 kHz, where a third of their energy lay. `breath` was 12 dB louder than Mako's breath and came down by 12 dB, the cries of pain by 3 dB, and the motor sounds of blows went up by 2 to 3 dB. Short motor sounds start anywhere between 0.4 and 1.8 s of the 3.2 s take, so that two blows do not sound the same.
- `call_horizon`, `call_grok`, `call_grokwins`: the announcer's lines for Grok lie in `public/audio/voice_grok1.webm`, made by `tools/audio/grok.py`.
- `wreck`: in scenes against him `gore` and `spill` become torn steel and sparks, and blows in them land on steel.

## src/audio/horizon.ts

- `HORIZON`: the sounds of EVENT HORIZON, made from existing ones. Each of the first five blows has a chime one step higher and is a little louder than the one before. The loudest 400 ms measure -11.7 dB, FURNACE -11.4 and THOUSAND CUTS -11.3.
- `horizonSounds`: chime, glass and rumble are the bell, the debris, the boom and the quake, pitched and filtered.
- The announcer has no line for this finisher. With the classic bodies the scene of FURNACE is shown instead, so `createScene` and `createVoice` treat it as FURNACE there.

## `src/audio/wear.ts`

- `WEAR`: what each fighter wears, as it sounds: what a blow meets at head, body and legs, what guards, steps, lands and rattles. Grok was the example: a blow on him rings on steel, so you hear whom you hit. Now Mako answers in thick rubber under a hard mask, Flint in composite armour, Bram on bare skin, Vesper in a padded flight jacket, Wren in wound cotton, Dawn Mage in satin. The sounds come from `tools/audio/wear.py`.
- `big`: a hard blow is not a louder small one. It has takes of its own, deeper and longer.
- `giant`: the free Mako fights bare-chested. Only the recorded one wears the suit (`suited`).
- `flesh`: armour swallows part of the blow on the body below it, so plates take some highs out of `blow_*`.
- `outfit`: by kit and not by family. Flint and Bram move like Mako, Vesper, Wren and Dawn Mage like Sable, and for a long time they also sounded like them. The family is the answer until the first frame tells the kit.
- `edge`: the bright ring that everybody liked on Grok from the first day. It is as loud as it was, and his hollow body comes in under it.
- `createCrowd.update.ahead`: by kit. `chant_mako` and `chant_sable` shout those two names, so the crowd must not use them for Flint or Wren; everybody without a chant of their own gets "Hey!".
- `swing`: what rides on the whoosh of a heavy swing (`<kit>_air`). It is part of the fighter's own voice file, so it costs nothing in the first download; until that file is there only the whoosh plays. Its loudest moment is 0.09 s after its start (`REACH` in `fight.ts` and in `tools/audio/roster.py`, change both).
- `land` and `throw`: a fall adds `big.mid` of the one who falls, Grok's 5 dB louder than the others; a throw sounds like what the thrown one wears.
- `accent`: leave the first transient clear. The accent of a combo comes 35 ms later and climbs with the count.
- Measured: normal takes at -14.5 to -15.5 LUFS, heavy ones at -10.5 to -11.5, no peak over -1 dB. Two takes of one family differ by at least 2 dB, 4 to 8 dB on average. An audio model (CLAP) that did not know the files put 102 of 112 takes next to another take of the same family.

## Voices that come with their fighter

- `createCast`: `public/audio/cast.json` lists one file for each of Flint, Bram, Vesper, Wren and Dawn Mage, about 100 KB each. It is fetched when that fighter plays. Until it is there they borrow the cries of their family, and a phone lets go of a voice when its fighter leaves, because unpacked sound is what makes the page large.
- `call_<kit>`, `call_<kit>wins`: the announcer used to call Mako the winner when Flint or Bram won, and Sable when it was Vesper or Wren. The lines are in `voice_calls1.webm`, made by `tools/audio/roster.py` with the same voice as the others. A speech recognizer wrote each of them down correctly.
- `idOf`: the versus picture says Dawn Mage, the sounds are filed under `ranger`.
