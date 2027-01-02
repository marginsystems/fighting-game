# Notes on game

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/game/ai.ts

The planner consumes observations from `ai-senses.ts`. Keep reaction delays and the random stream independent of frame rate. The weighted choices, combo routes and level settings below live in `ai-profiles.ts`.

- The computer opponent. It plays like a person: it sees things late, follows a plan, makes mistakes and remembers what you like to do. It knows only what a player can see. An action of the other fighter reaches it after a reaction time, the buttons never do. The same seed gives the same choices.
- the one that defends: it blocks more often than level 4, which attacks, but it waits, lets go and seldom hits back hard
- Confirm a cross into a hook, then finish with a kick or spend a bar. The AI uses the same cancel windows and buttons available to the player.
- `LEVELS`: delay: steps until it understands what it sees pause: steps between two plans guard, tech, air, punish: how often it blocks, escapes a throw, answers a jump, uses a mistake drop: how often a combo falls apart confirm: how often it goes on only when the blow landed fire: use of meter learn: how fast it adapts calm: steps after a grab before it grabs again, being thrown over and over is no fun
- `CATCH`: Somebody who does the same thing again and again: [so many times in a row until it catches on, how often it then does the right thing about it, so many blows of any kind without a pause until it knows that they only press]. The weak ones need longer and still slip. The first opponent is mild: most people press one button in their first minute, and about one in four of them is to win. So he has a bad day in [.., so many of his fights, how often he then does the right thing]
- `SLOW`: so much surer for every step a blow takes to come out, and against somebody who presses anything
- `HASTE`: fewer steps than this between two blows are no pause, and after so many without one it expects nothing any more
- `ROUTES`: where a blow can start a combo, from easy to hard: [level, bars, route]. ^ jumps after them
- `SHORTER`: the free bodies of both reach less far in the air than the recorded ones: with them these routes end sooner
- `PLAY`: what they like to do in the open: [plan, weight, from, to (metres between them), move]. A style shifts the weights
- `vesper`: fire from afar and in behind it, away again when somebody is close
- `flint`: walks in, through a blow if need be, and gets hold of them
- `wren`: in and out all the time, low, then over it
- `bram`: slow in, sure of what he can take, and then the hands
- `HABITS`: which move they reach for when something calls for one. Lists: the first that fits. Pairs: [up to this throw of the dice, move] answer: after a blocked blow ('G': a throw) turn: when only the next word is theirs punish: into somebody who cannot act stop: into somebody who walks in air: against a jump leap: in a jump, under: instead, when the other one ducks landed: after a jump that hit cancel: how seldom S follows a blocked blow far: sent over the floor while they lie there, or hung over them (hang) through: [[move, metres from, to, how often, only against what stays low, [steps] until the shot arrives]]: through or over it wake: when they rise reads: knows a throw by the arm that winds up, not only by what flies
- `STYLES`: habits of a person. even: a bit of everything
- `LEAN`: the same skill is worth more to one of the two: low down Mako's single blows, high up Sable's speed. So each level holds one of them back a little (found with the tournament in test/cup.test.ts)
- `LEAN_FREE`: with the numbers of the free bodies (FREE in src/sim/moves.ts)
- `skill`:
  - No patience closes faster than The wall but still commits on block.
  - From above introduces slower reactions before Double shift's long strings.
- `urgency`: The clock matters once a rival knows how to defend. Compare the same fractions as the timeout rule. Behind, it presses as the clock runs down; with a lead, it holds back and lets the clock run out.
- `createAI`: options may also be a plain number: the seed. alert: false never catches on to somebody who hammers, for comparing
- `createAI.skin`:
  - how far a move reaches, counted from middle to middle
  - so far in front of its middle a body can be hit

### What it sees

- `createAI.look.known`: nobody is equally quick every time. When the last blow it saw is an old friend it hesitates less, but it never knows more than two steps before its level allows
- `createAI.look`:
  - they stopped: all is forgotten
  - somebody who never stops pressing: better let them run into the guard

### The skills of the others

- `createAI.hunch`: She burns up and stands somewhere else. Nobody sees where before it is nearly too late, so everybody has a hunch when she goes: some know that she comes out behind them, the others go on guarding where she was
- `createAI.stone`: The double of the other one stands in the way: ahead is how far away it is, null when there is none, when it has not understood yet what that is, or when it does not think of it. mine: my own stands
- `createAI.fire`: The burning coals of the other one: no place to stand on. fire: how far away the near and the far end are, null when there are none or it does not think of them. Its own are a wall for the other one
- `createAI.onIt`: who is heavy hops back too short
- `createAI.intoIt`: would I run or strike into it?
- `createAI.rob`: they stand there and cannot move: the best string there is
- `createAI.reel`: pulls them in, and there they stand, right in front of the hands

### Somebody who does one thing over and over

- `createAI.rut`: id: the blow they begin with, n: how often in a row any: blows without a pause, whatever they are last: the blow just before still: steps without one, rest: so many as a rule hot: they put fire in it whenever they can did: my last answers
- `createAI.notice`:
  - its delay is never quite the same, so it may look at one moment twice
  - whoever blocks, jumps, goes back or grabs does something else
  - what comes by itself from the same button belongs to the blow before
- `createAI.notice.quick`: a blow after a long fall says nothing. A throw takes its time and hurts more: two are enough to notice
- `createAI.notice.any`: no telling which button comes next, the quickest one is to be expected
- `createAI.wit`: does it do the right thing this time? A slow blow is easier to read than a quick one, and a guard helps against anything. Draws nothing as long as nobody repeats themselves
- `createAI.falls`: when the first thing that comes from above is down
- `createAI.day`: the first opponent has a bad day now and then. Which it is shows when it catches on for the first time in a fight
- `createAI.out`: steps until a move can hit. A blade has to fly first
- `createAI.flies`: so long a shot is in the air from there to here
- `createAI.due`: steps until their next blow is there, by the beat they keep, counted on from what it saw. 0: no telling, better keep the guard up
- `createAI.ducks`: it goes over me when I am down
- `createAI.goes`: does their string go on after this blow?
- `createAI.squat`: the guard against this blow. Down low it stays where it is, upright it gives ground
- `createAI.openings`:
  - which of my blows land before theirs does, when that one (id) needs t more steps
  - what is flying already would be there first
  - they would shrug it off
  - it would pass over them
  - my own armour takes it
  - from where they do not reach
- `createAI.openings.d`: who runs at them meets the shot half way
- `createAI.counter`: hits back, every time with something else
- `createAI.outwit`:
  - It knows what comes: walks up to where they just do not reach, or right up behind its guard, lets the string run out and hits back. calm: so long it only holds its guard
  - the hole in their string
  - they lie on the floor or get up: be there, with the guard up
- `createAI.outwit.hands`: who runs with open arms can be hit at any time. No guard helps: wait until they come close enough, or be gone
- `createAI.tidy`: two taps the same way are a dash, and it did not mean one
- `createAI.threat`:
  - is something on its way that could hit me? level: how to block it. A blow is known from what was seen c.late steps ago, a blade once it has flown for c.late steps
  - something hangs over my head, or comes down already: it glows on the floor around me
  - ash: it comes from somewhere
  - she sweeps, and where the foot does not reach the coals will lie
  - somebody comes running with open arms: no guard helps
- `createAI.over`: a high blow goes over somebody who is low

### Plans: each step gives the buttons to hold

- `createAI.mine`: presses a move until it comes out. Of some shots only one may fly at a time
- `createAI.keep`: some moves come only when the button of another one is kept down
- `createAI.lands`: waits for the blow to land: 'hit', 'block' or nothing
- `createAI.combo`: a landed blow goes on with a route it knows
- `createAI.pressure`:
  - the other one blocked: stop, trick them, or grab
  - low levels just go on pressing
- `createAI.grab.again`: Leave a playable gap even after a long throw scene by a grab specialist.
- `createAI.jump.any`: it goes by what it saw some steps ago: who ducks at the last moment still gets out of the way of a kick
- `createAI.jump.h`: how high the foot will be when the blow comes out
- `createAI.slip`: arms that no guard stops: hit them first, or be gone when they close
- `createAI.through`:
  - a blade comes flying: jump over it, or run him through it
  - the leap must be high enough when they meet
- `createAI.aside`:
  - out from under it: on past it where there is room and time, or back, and never with the wall in the way.
  - who is heavy hops back too short
- `createAI.shield`: walks on, blocks it at the last moment, walks on
- `createAI.bursts`: in behind the own ball, as long as it keeps them busy A slow ball at the height of a head: under it, or a quick blow that bursts it, if one of theirs goes that high and comes in time. Who has not seen it coming stands there
- `createAI.sends`: Her own ball: after it and strike it at the other one, or come in under its cover. Who is down on the floor under it or waits for it far away gets the bolt
- `createAI.ready`: no plan for a moment. In reach of the other one a person rather blocks
- `createAI.hover`: steps in and out of reach, the way people do while they think
- `createAI.wait`: blocks and waits for a mistake
- `createAI.guard`:
  - holds away from the danger until it is over, then answers
  - the turn may be mine now
- `createAI.guard.right`: reads high and low correctly
- `createAI.more`: the move they are in has another blow
- `createAI.learnt`: do they go on after a blocked blow?
- `createAI.answer`: the best thing that is fast enough and long enough after a blocked move
- `createAI.turn`:
  - nothing is open, but the next word is mine: what comes out before their quickest blow, and reaches
  - they mostly go on after this one: better keep blocking
- `createAI.antiAir`: the other one is in the air and comes closer
- `createAI.choose`:
  - they lie on the floor: walk up and be there when they rise
  - somebody walks in: put a long blow where they are going to be
  - no use staying away from somebody who shoots
  - a figure of stone between the two: over it, a shot into it, or time. Behind my own it is good to wait
- `createAI.choose.defending`: A player who repeatedly stands to block invites a sweep. A low guard invites an overhead. Use remembered blocks, never their current buttons.
- `createAI.choose.slower`: against somebody who never stops pressing only blocking helps

### What worked is done more, what was punished is done less

- `createAI.read.m`: the match. Without it the two fight on with nothing flying between them
- `createAI.read`:
  - held: tear loose, if it saw it coming
  - it lies under the own feet and has not caught yet
  - seen too late it only stands there: a guard in the last moment would be a parry
  - up and over it, or back out of it, before it has caught, or at least the foot is blocked
  - the floor goes: up, and down on the one who kneels there
  - once for each block, or everybody would find it sooner or later
- `createAI.read.plan`: Decide once per impact. Toggling back every frame during hitstop can buffer an accidental backdash on the very first free step.
- `createAI.read.n`: it does not walk into the stone
- `createAI.getUp`: getting up: block, strike through, jump away or grab

## src/game/arenas.ts

- Another arena while the game goes on. The wish comes from the title, the new arena is built behind the one that stands there (src/view/world.ts), and it melts in as soon as nobody fights and no scene plays.
- `createArenas`: free(): whether it may come in right now. match(): the match that runs behind the menus
- `createArenas.here.machines`: whether the finishers that need one have been prepared. The first arena can be one without them
- `createArenas.bring`:
  - one at a time: whoever chooses twice gets the second one, and the first is given up on the way
  - the browser took the graphics card away meanwhile
- `createArenas.settled`: before a fight: nothing when no arena is on its way, otherwise a promise. One that takes too long is given up, and the fight begins where one is

## src/game/drills.ts

- `createDrill.start`: a combo is chosen by its place in `STRINGS`. "In turn" begins at the first one that was never done. What was done is kept in the save as fighter and place, `sable2`.
- A training route advances on confirmed moves. A multi-hit special fills one step, the jump in an air route counts only once the launcher has actually connected. 'all' leads through every combo of the fighter, from easy to hard: one that is done brings the next. Whoever comes back goes on where they were.
- `name`: a hit names the clip, not the move: a hot one goes by its plain name, and what flies says where it came from
- `createDrill.next`: the next one of all, after the last one the first again

## src/game/floor.ts

- The others in the hall: who is here, where they are, and who asks whom for a fight. Everybody's place comes as a place (src/game/roam.ts). The blows somebody shows come as held buttons, and a silent match of their own (Shadow) turns those into movement again. So nobody has to run the same rules to see the others, only to fight them.
- `PACK`: steps in one message, steps that are held back against an uneven line, when it hurries, metres at which a place is simply taken over, how high the walkway is, seconds of silence until somebody counts as away, until an unfinished move goes on without word, how long one line of news stands
- `Shadow.ghost`: a second one in the same place: the body can leap away with it while the player goes on training
- `Shadow.drop`: down from the walkway, or from where a leap has got to
- `Shadow.leap`: and up again. Nobody listens to buttons any more
- `Shadow.hear`: one message: where both stood, then runs of buttons and steps
- `Shadow.one`: both browsers count the same, so there is hardly ever anything to correct. Where there is, it goes in small parts
- `Shadow.count`: nobody stands across from them here, so no blow may meet the one the match needs there
- `Shadow.step`: no word: who stands goes on standing, who was in the middle of something waits a moment for the rest of it
- `createRecorder`: the blows I show, packed for the others. send({ t: 'do', ... })
- `createRecorder.step`: before every step of my own match
- `clock`: Who is here, who asks whom. net: ask(id), unask(), yes(id), no(id), say(message). show(state): for the interface, only when something changed. ring(): somebody challenges me. partner(kit): whom their match has across from them
- `createFloor.guests`: gone: metres I have walked here, told: seconds the second line was there. Nobody is told what they know
- `createFloor.meet`: the one button: an answer when somebody asks, otherwise a challenge to whoever is nearest or was tapped
- `createFloor.refuse`: not now, or my own challenge taken back
- `createFloor.people`: where the others stand, for whoever walks into them
- `createFloor.look`: for the interface. off: a line instead of the others while there is no connection
- `createFloor.update.far`: the one who was nearest stays so for a moment, so the name does not flicker between two

## src/game/flow.ts

The menu flow selects modes and starts loads. `flow-state.ts` tracks the active request, pair, tape, lesson and duel. `flow-network.ts` handles the hall, invitations and remote pair. `flow-battle.ts` advances the introductions, fight, finishers and result. A new request supersedes callbacks from the previous one. A late model must never change a fight already on screen.

- What happens when: title, fighter select, ladder, two players, training, pause, finisher, result, rematch. It opens the screens of the interface and hears its wishes through act(name, data); both are listed on top of src/ui/index.ts. It never cuts to black: rounds go over into each other, a new match comes behind the two names or with a whip of the camera. An interface that has no screens yet goes straight from fight to fight.
- `FINGER`: FINGER: a finger on the picture counts like a button where a button goes on. Steps: until the fight is called, until the next round, one plain shot of an entrance, how long the end of a match is looked at
- `PEOPLE`: who sits in front of the screen: [left, right] online: a duel. world: the hall where everybody who is online walks around until somebody wants to fight
- `createFlow`: place: what the player sees (title, select, names, fight, pause, result). kind: what runs (demo, ladder, versus, training, show). mode: what was chosen on the title

### The open world: one hall for everybody who is online. One walks around in it and sees the others. Space challenges whoever is nearest, an answer makes a duel of it

- `createFlow.join.lost`: one goes on walking, and the line comes back by itself: at once the first time, then with a little more patience
- `createFlow.wake`: the page is looked at again: whoever lost the line meanwhile does not wait for the next try
- `createFlow.openWorld`: Into the hall: from the title, a duel, the lobby or a result. My fighter walks in there, the other body that stands ready is not seen
- `createFlow.wide`: black film bars while a scene runs; the fight display steps aside by itself and comes back

### A match starts

- `createFlow.pose`: entrance or win pose: a scene of its own where there is one, otherwise a plain shot of so many steps. A scene has its own clock and says itself when it is over
- `createFlow.acts`: the entrances one after the other. acts: who still has to come, wait: the step of the rules at which it goes on everybody comes in once per visit. met: who was already seen
- `createFlow.teaches`: where hints are wanted at all, and which
- `createFlow.basics`: the combos of the training. Whoever does not know the basics yet learns those first
- `createFlow.recognise`: Keep a local badge even when the practice and the fight are on different days. The analytics comparison stays within one visit.
- `createFlow.begin`: Store the command rule on new tapes. Legacy playback keeps its original window.
- `createFlow.swap`: another picture: the camera whips away from this one and comes back to that one
- `createFlow.rival.arrived`: First shift walks into jab range once. Don't run a hidden attack plan while waiting, or the opponent could resume halfway through a combo.
- `createFlow.show`: the whole game plays by itself: for pictures and the trailer
- `createFlow.loadReplay`: watch reports whether playback started synchronously. The browser API also loads missing actors, and resolves only once the tape is playing.

### The next rival of the ladder is loaded while the result still stands there, and steps in behind the turn of the camera

- `createFlow.bring`: who cannot be loaded does not come, the old rival stays

### The way there

- `createFlow.settled`: an arena that was chosen on the title and is not there yet comes first (arenas.ts)
- `createFlow.quit`: the streak counts until here
- `createFlow.title`: a computer begins with the others while the title is read
- `createFlow.stand`: both stand face to face behind the choice, close enough to be seen between the names came: the sides where somebody new stands. They come in with a dash, and the camera goes on where it was
- `createFlow.dashes`: metres a dash covers
- `createFlow.next`: everybody else, those one step away first, and with each the rival who would stand there
- `createFlow.told`: On a first visit the picture of a new fighter can take a while to build. Whoever has chosen is told, until the fighter is there or the choice is given up
- `createFlow.prepare`: A fast second pick or Back cancels the old load. A failure never replaces the visible pair with half of a new one.
- `createFlow.quickDuel`: this duel came out of a search, from the queue or from a challenge while the queue line was open. A result can observe a waiting public opponent without occupying a seat. Only a deliberate search can graduate into a live match.
- `createFlow.inputs`: `state.keys` is what the player really holds. A demonstration plays with keys of its own and a recording gives the keys to the partner. The visit counts the play of the person, so it reads only `state.keys`.
- `createFlow.backToResult`: Finding a partner is provisional. Either client can still fail to get both fighters or leave the ready screen before the relay starts play.
- `createFlow.find`: starts the search or cancels it. The hall line stays open beside the queue line: the relay does not count a guest of the hall as seated, so one player may hold both. Leaving the hall for the queue hid two lonely players from each other: one searched, the other one walked through an empty hall.
- `createFlow.hush`: closes only the line that watches the queue (`flow-scout.ts`). The next fight, the school and a rematch use it, so the search survives them. `stopSearch` ends the search as well.
- `createFlow.meet`: the queue line becomes the session. Over a fight or a lesson the name stands there for three seconds first. On a result nothing is interrupted, so the lobby comes at once.
- `createFlow.fellThrough`: the duel ended before it started. Back to the result, to the same rung of the ladder, or to the hall. Only when the other one left does the search start again: a fighter that cannot load fails the next time too.
- `createFlow.kept`: rung, streak and falls of the ladder run an online duel pushed aside. Taken before `quit` ends the run. `prepareFight` picks it up again once both fighters are loaded, `quit` drops it. It is always the player's own run: a second online fight from the hall still offers the way back to it.
- `createFlow.screen`: the word `visit.cancel` gets for where the player was.
- `createFlow.open`: One line to the server, for a private room or for the open world. Both end in the same duel.
- `createFlow.open.load`:
  - The others jump back up to the walkway before two new bodies need their memory.
  - Draw both rigs behind the matchup before signalling ready. Cold shader compilation must not consume our first live combat ticks.
- `createFlow.open.end`: the line in the hall says why, it is the first thing one looks at there
- `createFlow.names`:
  - the names of both, then the fight
  - whoever has been seen coming in does not do it again: then the fight melts in behind the names
- `createFlow.gone`: another picture needs a reload, and afterwards the player is where they were: the same fight from its first round, or the one that comes next
- `createFlow.comeBack`: was: what the bookmark kept. The two who were there have been loaded with the page

### The match itself. Everything that changes it goes through here, so a tape can do the same again

- `createFlow.step`:
  - before every step of the rules. a, b: what both hold
  - During the film game.tick already samples local skip presses. A delayed echo of the same button must not count as the second confirmation.
  - Both seats settle on the first confirmed tick after the choice. The local film can finish or be skipped without changing combat.
- `createFlow.after`:
  - after every step: the numbers of a new move in training (the hint about the basics stands in their place), the keys of a finisher that are right so far
  - nobody chose: the names go
- `createFlow.update`:
  - after every picture. real: true seconds
  - a tape that ends in the middle
- `createFlow.since`: a press where nothing is fought goes on: entrances and win poses end at once. A finisher asks first, because at the end of a fight people still hammer the buttons. since: seconds the picture has been there, asks: so long the question stands, before: what was held already, goes: what comes after the win pose rerun: the last blow is shown once more, still: seconds without a press
- `createFlow.hurry`: a press of its own ends the replay, hammering on after the last blow does not
- `createFlow.hop`: Enter, Space or a press on Skip: the same as a button of the fight
- `createFlow.skips`: whether a press goes on right now. A finisher asks first and has its own words
- `createFlow.leave`: straight to what comes next. The win pose goes on behind the result
- `createFlow.choice`: The rules own both the clock and the input history, even in slow motion.
- `createFlow.offer`:
  - two ways to end it, with the time that is left. Without an answer the loser falls by themselves
  - A pause rebuilt the cards. Restore the bar and lit keys before the next frame.
- `createFlow.finish`: the last picture of a finisher stays
- `createFlow.result.place`: the column stands on the other side of the winner's face
- `createFlow.result`: a lost fight says why another try is worth it, and the one thing that would have helped most
- `createFlow.timers`: time of the flow itself, not of the fight. It waits in the pause

### What the interface shows, and what it wishes

- `createFlow.act.mine`: Pausing for the lesson list would otherwise freeze the incoming stage.
- `createFlow.act`:
  - giving a fight up ends the run like a defeat does, else nobody would ever lose one. Its wins are sent once, the next run starts at 0
  - A cancelled matchup can have put the local player on the right.
  - from the winner to both of them, behind the names
  - the player's own press for the light picture. In Settings any picture is chosen first, and a fight of the ladder that is left for it is given up like with Restart

### What the match tells

- `createFlow.explain`: when no last blow has decided, a short line says who gets the round and why
- `createFlow`: the blow once more, without bars, clock and words
- `createFlow.strolls`: the open world: my own place in it, one step of mine (gives back what the match underneath may hear), everybody else, and what the interface says about them while one can answer
- `createFlow.stroll`: Walking and dancing are consumed locally before the combat step.

## src/game/game.ts

`contracts.ts` describes the dependencies of a session. `services.ts` and `src/ui/surface.ts` describe the calls the game makes across module boundaries. The live controller constructs the shot director by default. Tests can supply its clock explicitly. The current match can be absent while the title screen is active.

- The loop of the game: steps of the rules, pace of time, and what the picture, the sound and the interface get each time. What happens when is decided in flow.ts.
- `told`: a mistake somewhere must not stop the game: it is written down once, what broke is left out of this picture, and the next one comes anyway
- `NONE`: without scenes every move is played by the rules alone
- `createGame.wire`: the rules never hear when somebody who listens to them breaks

### The inner picture gets smaller only when a machine cannot hold 60, and never without a word

- `createGame.quality`: from then on the pause and the result offer the light picture. Nobody is told in the middle of a fight
- `createGame.soon`: who may be chosen next is made while the choice is open. A phone lets them go again when the fight starts
- `createGame.match.free`: the free bodies stand there, their limbs end elsewhere than those of the recorded ones
- `createGame.start`: called once by main.ts
- `createGame.begin.scenes`: the recorded plans also for the recorded Grok against Dawn Mage. The rules never read them while she is in the ring (`hasMage`), only the sound does, to tell EVENT HORIZON from FURNACE.
- `createGame.begin`: a new match. who: [left, right], hands: a computer opponent or null for a person. The rules always get the two who stand there, by name: each has numbers of their own
- `createGame.warm`: behind the loading picture: every scene, effect and screen once, so that nothing has to be built in the middle of a fight. said(share): how far it is. brief: for phones, effects and bodies are only prepared and not drawn as well, the wait is long enough there
- `createGame.rehearse.breath`: room: view/line.ts, until the card is no more than one portion behind. Without it only a moment for the page
- `createGame.rehearse.looked`: the bones for the look inside of both fighters, 1.4 s of arithmetic on a slow phone, most of it on a second core (src/aside). Without one they are fitted while the card builds the shaders, from fit() on, when the page has nothing else to do. Their own shaders are asked for as soon as they fit. Before, everything waited for them. A phone (brief) does not do it here at all: `createDressing.deepen` does it once the game is there, as for every fighter who is chosen later. A slow phone is at the title .3 s sooner
- `createGame.rehearse.letters`: the same for the words in steel, 1.5 s. Observe failure as soon as the work starts. If it fails during shader preparation, report the failure to the caller after the interface has warmed.
- `createGame.rehearse.effects`: smaller than the canvas, so that the step that enlarges it is built too
- `createGame.rehearse`:
  - first without drawing: all shaders start to build at the same time, and what the processor has to prepare is done meanwhile (view/ahead.ts)
  - the page has nothing to do while the shaders are built: time for the interface
  - then for real, because a graphics card also has to see each of them once. In small portions, and the page waits for the card in between without standing still: in one piece it was deaf for 3 to 6.6 s, and a tap on the loading picture was answered after that
  - a computer draws the effects, all in the air at once, and the look inside both bodies. It used to play every scene for real as well, sixty pictures: without them a first visit is .9 s shorter and a later one .4 s. What only a scene shows is drawn on the names now, one surface after the other (view/dress.ts)
- `createGame.rehearse.early`: what was noted before the scenes comes after them: a super needs its own surfaces first, and most of the rest has been on the screen by then
- `createGame.rehearse.dry`: noted: whether what comes up is written down for the names (`Ahead.debts`). Not for the look inside the bodies, which has its own turn
- `createGame.alone`: when the others in the hall have jumped back up. Their bodies make room for two new ones
- `createGame.tap`: a finger on a name instead of keys
- `createGame.tick`:
  - one picture. real: seconds since the last one, at most a twentieth, so that nobody jumps after a stop. gap: how long it truly was
  - names: both are chosen and announced, the fight begins in a moment. The choice itself is 'select'. The open world is no fight
  - a scene keeps its poses while the game waits
  - the rules wait and see no keys
  - when the rules themselves cannot go on, the fight ends and the title comes. When that happens behind the title, the picture stands still there and the menu still works
- `createGame.tick.blind`: picture by picture the interface has no clock of its own
- `createGame.tick.held`: a blow stops both. A scene with its own clock does not wait for that
- `createGame.controls`: Carry a quick Up press through a confirmed launcher’s freeze to the first actionable step. Record the held input itself so old tapes and AI stay unchanged.
- `createGame.steps`: a scene with its own clock: the rules wait. Before the first round they only count, so that a button is heard and goes on
- `createGame.here`: the open world: I walk, the match below only knows my blows
- `createGame.signs`: the names over the others, and what Space does
- `createGame.face`: where a face stands in the picture, 0 left to 1 right. Nothing when it is not in it
- `createGame.arenas`: the picture belongs to nobody while the menus are open, and behind the names

### Who hears about what

- `createGame.power`: bodies that snap, faces, and the jolt of the picture: view/feel.ts, view/moods.ts
- `createGame`:
  - the skills of view/skills.ts as the hand and the camera feel them
  - the camera leans into a counter or a crushing blow, and swings once around a falling body. The scenes do this themselves

### The pause key, and a page that is left: the fight waits and is quiet

- `createGame`: the open world goes on behind another window, so that a challenge can still be seen

## src/game/hall.ts

- `LOW`:
  - The people on the walkways take part in the fight. They are seen at the same moments at which they are heard (src/audio/crowd.ts): they duck back at a crushing blow, cheer a good turn, and beat the railings while somebody is nearly down.
  - under this share of health they chant. So many seconds until the same reaction comes again
- `createHall`: crowd(name, amount): how they move, 'cheer' | 'gasp' | 'chant' | 'idle', and how many join in (0 to 1)
- `createHall.chain`: how many blows each side has landed in a row
- `createHall.react`: a bigger reaction takes over at once, a smaller one waits until this one is through
- `createHall.reset`: another match: they stand and wait
- `createHall.update`: once per picture. real: true seconds

## src/game/hints.ts

- The first minutes: one short hint at a time with the keys drawn. It stays until it is done or closed, and each comes only once. What is needed right now goes before what is only next in line: who is being hit reads how to block, not how to walk.
- these never come by themselves, only at their moment
- `kept`: the odd one of each fighter lies on back and special, and has its name in the table of the moves. Hers is there for who keeps the button down
- `LESSONS`: k: how a button is called here, f: the fighter of the player, back, fwd: the ways as they lie right now
- `PRACTICE`: with a partner who does not attack by himself: what can be learned there. The combos come after it
- `opening`: the first keys, for the loading picture: the words of the lessons, for somebody who will start on the left. What is understood does not come again
- `WAITS`: seconds a need waits for its turn, seconds in which two blows count as a beating, metres beyond the reach of a blow
- `goesLow`: whether the blow of this event has to be blocked low. `def` is the one move this fighter is doing at this moment, and `level` of an event only says where it met the body. A shot flies on after its move, so it says nothing
- `stands`: whether this one holds back standing up, whether a blow starts where it cannot reach
- `createCorners`: Two people at one screen learn independently. Nothing here goes into the solo lessons or the next match.
- `createHints`: say(text): shows a hint, an empty text takes it away
- `createHints.on`: while a fight against the computer runs, or 'practice'
- `createHints.basics`: whether this fighter still has something to learn in the practice before the combos
- `createHints.wants`: for what is told somewhere else: whether the player still needs it, and that it is done
- `createHints.again`: from the start again, from the settings or the pause screen
- `createHints.hear`: what happened. side 0 is the player
- `createHints.update.away`: a menu is open
- `createHints.update`: what waits for its moment waits for the next one after the round
- `TIPS`: What would have helped most in a fight that was lost: what to press, and the number it comes from. Counts one fight of the player (side 0) against the computer. share: how much of the lost health went that way, or how much it weighs when it cost none The tip is for the next try. There the player stands on the left again, so back is always the left key here, whichever way they looked at the end
- `createAdvice.hear`: only the first blow of a string could have been blocked, the others belong to it
- `createAdvice.tell`: foe: the name of the other one. The same advice twice in a row counts for less, somebody who read it already knows it

## src/game/input.ts

- Everything a hand can press: two players on one keyboard, gamepads that may come and go, and the touch buttons of the interface. A press is kept until the rules have seen it, however short it was. Keys can be changed and are remembered in this browser.
- `PAD`: standard gamepad: the four face buttons are the four blows, shoulders are fire and throw
- `TOUCH_NAMES`: the thumbs of the interface: the throw is light and medium together
- `createInput`: target: where keys are heard. store: something like localStorage. pads: gives the list of gamepads. touch: the main pointer is a finger, so the first hint shows thumbs, not keys

### A seat knows what every source holds (a key, a gamepad, the fingers), so letting go of one never takes away what another still holds.

- `createInput.heldBy`: It also counts the presses the rules have not seen yet, two at most
- `createInput.press.fresh`: A second source can take over a held action without a release and another tap.
- `createInput.hear`: gamepads and fingers tell everything that is down at once. Nothing counts while a menu is open or the page has lost the focus. Back again, a direction that is really held counts at once, a button only after it was let go
- `createInput.whose`: alone, both halves of the keyboard belong to the one player
- `createInput.meant`: a letter key that has nothing to do by its place counts as the letter on it: the A of a French keyboard lies where others have Q, and a hint says A where the browser does not tell the layout
- `createInput.uses`: ctrl and alt belong to the browser, unless somebody plays with them
- `createInput.onDown`: a computer that holds its command key never tells which other keys were let go
- `createInput.onDown.k`: Space challenges and answers in the open world, Backspace says not now. Whoever plays with one of them keeps it for that

### Gamepads: looked at once a picture. Alone, every gamepad steers the player. In a match of two the first one that is used takes the first seat

- `createInput.look`: and the next one the second. A single gamepad takes the second seat: the other player has the better half of the keyboard
- `createInput.read`: the buttons of player i for the next step. A press that came and went since the last step still counts, and two quick ones are seen as two: the rules get a step without the button between them. Left and right together are neither, up and down together are up, on every device
- `createInput.touch`: the interface calls this with the buttons under all fingers, 0 when the last one is lifted
- `createInput.active`: off while a menu is open: its keys must not reach the fight
- `createInput.together`: alone (true): both key sets and every gamepad steer the first player
- `createInput.deviceFor`: In versus, a controller in the other seat must not change my button prompts.

### Changing keys

- `createInput.listen`: the next key that is pressed belongs to `action`. null: Escape was pressed
- `createInput.change`: whoever had the key gets the old one instead, so nothing is ever without a key
- `createInput.label`: how a key is called on this keyboard, for hints and the settings

### Shaking

- `createInput.ready`: letters as they are printed on this keyboard (A and Q change places in France)

## src/game/keys.ts

- `keyToShow`: Show the key a laptop has. Keep both bindings, and show a single remapped key as chosen.

## src/game/ladder.ts

- The way up for one player: opponents who get better and have habits of their own, and after the last one a run without an end.
- `first`: who stands on rung n (from 0): first the one a player always met first, then all others take turns. Nobody meets their own likeness
- `EASE`: a lost fight takes so much off the health this opponent starts with for the next try, so many times at most
- `rung`: the opponent of rung n (from 0). Past the last one it goes on for ever: level 5, changing habits, a little tougher each time
- `createRun`: one run: from the first fight until the first defeat. Afterwards one may try the same opponent again, but the streak starts over from, streak, falls: where it stood, after a reload
- `createRun.end`: the run ends: by defeat, or because the player goes back to the title
- `arcade`:
  - the arcade site keeps the best win streak
  - the site is not there

## src/game/flow-school.ts

- The way in and out of the fight school: the menu, the start of a lesson, the pause in it and what is kept after a pass. Lessons borrow the selected fighter. A ladder waits on its current rung.
- `createSchool.topics`: which lessons a fighter has comes from the rule table of this machine. Without the recorded fighters everybody fights with the moves of Sable or Mako, so the lesson of the own skill follows those moves.
- `createSchool.start`: a lesson that was never passed plays its demonstration first

## src/game/lessons.ts

- Every repetition uses the match's own inputs, contacts and recovery windows. The first two run more slowly. The last pass uses match speed, except where a throw has to be seen first.
- Each fighter has eight lessons: guard, throw, escape (`dodge` with Dawn Mage), the skill on back + special, punish, air, space, confirm. The ids are kept in the save and counted by the visit, so an id never changes its meaning.
- `throwLesson`: in a match with Dawn Mage a throw ends within the step in which it lands, and only a press two steps after the grab begins would break it. So there the lesson is `dodge`, leave the grab, and everywhere else `escape`, break it. They are two skills with two ids, passing one does not pass the other.
- `lessonsFor.dodges`: whoever lost to the throws of Dawn Mage is sent to `dodge` with any fighter. Once passed it stays in the list.
- `createLesson.inputs`: A held button from the menu or previous attempt cannot start the next.
- `createLesson.begin`: a lesson that waits for the partner begins with a tap on a direction, later repetitions begin by themselves. Without that tap an empty chair would collect misses.
- `createLesson.watching`: the demonstration uses the same inputs a player would give, so it can never show something that does not work. It counts as no attempt. Any strike skips it, and three misses in a row bring it back, also in a lesson that was passed before.
- `createLesson.keys`: what the player really holds. The demonstration plays with keys of its own, and those are not the play of anybody, so the visit never counts them.
- `createLesson.after`: the next repetition waits until the scene of a throw is over
- `createLesson.conclude`: a miss stays for 130 steps, because its line says why it failed. From step 40 on a new strike goes on at once, so nobody has to wait who has read it.
- `createLesson.light`: in the demonstration the lit keys are those of the shown fighter. A grab on glass is written as two buttons (`L] [M`), so it lights two.

## src/game/lesson-plan.ts

- `Plan`: one lesson. `starts` is left out where the partner comes to the player. `rest` is what the partner holds while the lesson waits. `demo` is the input of the demonstration and the proof in the tests that every fighter can pass.

## src/game/lesson-answers.ts

- `punish.partner`: This cue is painted after the current step. The next press has to survive the remaining guard recovery in the real input buffer.
- `confirm.fresh`: Require both a hit and a block. A failed branch can recur, in any order.
- `confirm.partner`: An established standing guard. A fresh back tap here would parry.

## src/game/lesson-basics.ts

- `guard.leaps`: fighters who move like Sable jump in, those who move like Mako swing from above instead. Mako's short jump misses whoever walks back in time.
- `escape`: a break works 6 to 16 steps after the grab begins, so the lesson runs at 40, 55 and 75 percent. More than one tap is allowed, as in a fight.

## src/game/lesson-skills.ts

- `SKILLS`: one lesson for each skill on back + special, named like the move. A test compares the names.
- `drag`: the chain leaves eight steps of advantage and the crouching light needs seven, so only a buffered strike is a combo. A later one that lands still passes, with a line that says so.
- `foresight`: a new kick, the same kick once it is known, then a throw that goes straight through the stance. The order is the lesson.

## src/game/online.ts

- The sandbox owns no account secrets. Only the arcade parent can supply a player card or a short-lived ticket for the Last Rites service.
- `frameStream`: The server sends consecutive pairs of inputs, not poses. Only these ticks advance combat. A packet arriving late can slow presentation but cannot change the order of moves, grant free hits or skip part of a combo.
- `frameStream.add`: a page behind another one draws nothing for a while: the fight goes on there, and is caught up with
- `frameStream.read.count`: Normally hold just one tick for jitter. Catch up after a stalled draw without advancing the sim past the last confirmed pair.
- `away`: the open world
- `duel.rules`: the server pairs only players whose rules are the same, or each would see another fight
- `duel.receive`: a fighter from a newer build
- `duel.known`: The open world. Whoever brings a fighter this build does not have stays unseen.

## src/game/pace.ts

- `BENDS`: How fast time runs. A counter, a super and a knock-out bend it, then it runs back to normal by itself. last: the blow before a finisher, shorter, the choice waits k: 1 = normal. hold: true seconds it stays slow. back: seconds until it is normal again
- `createPace.update`: real: true seconds since the last picture

## src/game/play-log.ts

- `playLog`: Send cumulative checkpoints to the Arcade host. Its beacon keeps only the last report per visit.
- `playLog.frame.phase`: game.intro records whether the match had an entrance, even after it ends.

## src/game/practice.ts

- What can be chosen on the training page, its first values and the check of what comes out of the save. A recording lives only until the page is loaded again, so `replay` comes back as `stand`.

## src/game/quality.ts

- `SLOW`: Keeps 60 pictures a second on slow machines: the inner picture gets a little smaller, never the scene poorer (docs/parts/combat.md, "Quality by itself"). A machine that holds 60 always keeps the full picture. So does one whose screen is simply slower: how fast the screen is gets measured first, while nothing is drawn. A new size stops the picture for a moment, so a larger one is only tried while nobody fights. The settings show how large the picture is, and "Full" there switches all this off. It looks at 45 pictures at a time. A machine where nearly every picture is slow gets its answer after three quarters of a second instead: counted in pictures alone, one that draws ten a second played for twenty seconds at the wrong size.
- `createQuality`: apply(k): k = 1 full, .5 half the width and height. told(k): called once, when a smaller picture was needed and has helped. weak(): called once, when no size is small enough for this machine
- `createQuality.mean`: single stops do not count, and among good pictures none counts for more than STOP. Where all are slow they count as they are: cut to the same length, .09 s and .06 s would look as if a smaller size had not helped
- `createQuality.tell`: below 45 a second and nothing left to try
- `createQuality.looking`: true for the first few pictures: draw nothing now, the time between them is the time of the screen
- `createQuality.beat`: the time between two turns of the page, drawn or not. Safari gives a page inside a frame of another site 30 turns a second until somebody taps into it, and that is when the screen is measured: an iPhone with a 60 Hz page counted 30 as all it can do, so the picture never got smaller. When most of twelve turns are a fifth shorter than the pace, that is the new pace. It only ever gets quicker
- `createQuality.choose`: choice: auto, full or a number
- `createQuality.tick`:
  - real: true seconds since the last picture, however long. free: nothing happens right now that a stop would disturb busy: a fighter who was chosen is being made, or gets his bones. That slows every machine down for a second or two and says nothing about it: a phone that holds 60 began its fight with half of the picture
  - a larger picture that is too much is taken back after a sixth of a second
  - one slow moment may be anything, two in a row are the machine
  - smaller did not help, down to the smallest (a screen that waits shows no gain until a whole picture is saved): back to the last size that did, as soon as nobody fights
  - the larger picture only held as long as nobody fought
- `createQuality.every`: turns of the page for one picture. A phone that cannot hold 60 at the smallest size showed 45 pictures of unequal length, and got hot on top of it. It gets every second turn instead: an even 30, and the size it had given up comes back step by step between the fights
- `createQuality.beat`: every second turn only helps while the page itself turns fast and the graphics chip is behind. A hot iPhone 14 Pro Max needs 30 to 40 ms of processor for a picture: there a turn left out is simply lost, about 25 pictures a second became 17. So `BRISK` is asked before the halving, and three slow dozens of turns (`LAZY`) end it
  - `AGAIN`: pictures until 60 is tried once more, between two fights. Each try that fails doubles it
  - `SURE`: so many good looks in a row, and the 60 stays
- `createQuality.tick.calm`: more was too much: back, and try again much later

## src/game/rate.ts

- How many pictures a second a fight really has. The settings say it afterwards, and whoever wants to see it all the time gets it beside the fight.
- `STOOD`: a page that stood still for a moment (another tab, a call, a phone that is looked at through a computer) says nothing about the machine. A longer gap than this ends the piece it lies in without a word.
- `createRate.tick`: real: seconds since the last picture. plays: somebody fights or walks right now, for menus draw less often. Gives the number every half second, otherwise null.
- `createRate.ran`: what the whole fight had, once there is enough of it: the average and the slowest half second.

## src/game/spent.ts

- Where the time of a picture goes, in milliseconds, next to the frame rate in the corner. Only the phone itself can tell whether its processor or its graphics chip is the limit, and Safari has no timer for the chip
- `turn`: from one turn of the page to the next. `code`: the rules, the bodies and the signs. `draw`: three.js and the handing over of its calls, paused pictures too. The first turn after a pause empties the purse first (`game.ts`, `playing`), so the last paused picture and its `code` sample never reach the first window. `card`: from handing a picture over until the chip is done with it, seen once a turn, so up to one turn too long

## src/game/reads.ts

- Coach only the local seat, from confirmed fight events. Inputs never leave the match. The visit counts a use only after that lesson was passed.
- `createReads.needs`: what the fight showed a need for. The own skill starts with one point until it was tried once.

## src/game/replay.ts

- The tape of a fight: who, which rules, and the buttons of every step. Played back, the same fight happens again, blow for blow.
- `RULES`: the mark of `REVISION` and of all numbers of the fighters, so an old tape is known as old. Other changes to the code of the rules do not change it: raise `REVISION` with them. Two players online must have the same one (online.ts)
- `createTape`: free: it was fought with the numbers of the free bodies keys: [buttons left, buttons right, how many steps] one after the other. marks: [step, what] for everything the flow did to the match (start, fight, again, finished, fall)
- `createTape.mark`: the entrances are not part of the fight: of the time before the first round only the last step stays, for buttons that are already held
- `readTape.marks`: what the flow did before this step
- `readTape.keys`: the buttons of this step

## src/game/reward.ts

- `PREVIEW`: Only the isolated Arcade preview can load the tag. There is no live mode.
- `ready`: The title's first tap asks about availability. Google supplies the callback for a second, explicit tap.
- `titleReward`: no reliable cap
- `titleReward.prepare.adViewed`: still earned in this document
- `titleReward.tap`:
  - Reserve before calling Google so a refresh or dismissal cannot buy another start.
  - Once handed to the SDK, a delayed show cannot be cancelled. Discard its document on a silent failure rather than let it open over the next fight.

## src/game/roam.ts

- Walking around in the hall while nobody fights: where the floor is, what stands in the way, and how somebody gets from one place to another. x goes to the right of the picture, z toward the camera, metres. The floor of the fight is .45 m higher than the hall around it.
- `R`: R: how much room a body needs. PLAY: the blows one can show the others while standing there
- `STREET`: Keep a body's radius inside the rails at ±5.24 and the lit paving up to z = 4. The spectators reach out from z = -1.65, in front of the stalls.
- `GROUNDS`: Of each arena: floors, where the middle of a body may be (left, right, back, front). things, what stands there: x, z, half as wide, half as deep, without a depth it is round. top: where the floor of the fight ends, beyond it one stands lower
- `foundry`: the floor of the fight, the hall in front of it, and the aisle on each side. Barrels, crates and the feet of the pillars
- `shrine`: the pilgrims' path between the posts, the glade in front of it, and the grass beside the posts. All of it is level. The posts and a tree
- `standOn`: which arena stands around the fight. Said once, when it is built (src/view/world.ts)
- `clear`: out of everything that stands there. people: [{ x, z }], they give way less than they take
- `rise`: how high somebody is who walks over the edge of the upper floor: a step up, a short fall down
- `createRoam`: Me. The match underneath only plays my blows: it stands still while I walk, and what a blow moves in its lane happens along the way I look
- `createRoam.placed`: the ground I was put on. Another arena has another one
- `createRoam.enter`: somewhere on the floor in the middle, where the others see who comes
- `createRoam.step`:
  - one step of the rules. Returns what the match may hear of the buttons
  - the body turns into its way, past the camera when both sides are as near: a face says more than a back
- `createRoam.step.jump`: Up moves into the scene. The unused Fire button becomes one jump press, replayed as Up by both the local match and remote Shadows.

### The others: their places come ten times a second and unevenly. They are shown a little late, so that there is nearly always a next place to go to

- `guest`: A visitor may be in a much larger hall. Keep the original samples and limit only the displayed target, including the short lead after a gap. Project along the ray from the middle of the lane. Clamping each axis separately would pile everyone beyond the two rails in one corner.
- `Trace.hear`: p: x, z, yaw, speed, dance. s: the clock of the sender in seconds, now: mine
- `Trace.step`: no newer word: who runs goes on for a moment, who had stopped stands there
- `round`: what I say about my place: x, z, heading, speed, dance. Often while I move, now and then when I stand

## src/game/settings.ts

- What the player likes: sound, blood, camera, picture. Kept in this browser and checked when it is read, so a broken memory never breaks the game.
- `sound`: volumes 0 to 1
- `camera`: how much it moves with a blow, 0 to 1
- `rate`: how many pictures a second there are, beside the fight
- `quality`: auto: as large as the machine holds at 60 pictures a second. full: always the whole picture. light: the version phones get, for a computer with a weak graphics chip. Only the player chooses it, and it needs a new start
- `createMemory`: one small memory for the whole game: settings, how far the ladder went, what was taught. store: something like localStorage. It may be missing or full, then things are kept until the page closes
- `createMemory.lasts`: whether anything is still there after a reload. A browser may refuse to keep it
- `PLACE`: where the player was before a reload for another picture. Only this tab keeps it, and it is read once. { mode: 'ladder' | 'versus' | 'training' | 'online', pair: [left, right], sets: won fights of both, run: { rung, streak, falls } }

## src/game/shots.ts

- `lens`:
  - The few camera shots of the flow that are not scenes: the two at the start of a match, the one on the winner, the one behind the choice of fighters, and the whip pan that hides the change to another match. Places count from the fighter, +x toward the opponent.
  - the whip: seconds away, seconds back, how far it turns
- `sable`: low and close past the shoulder, then the face
- `ranger`: she begins upright, so the lens begins higher
- `select`: both of them between the names, the camera drifts closer
- `TALL`: a phone held upright: far enough for both of them, and high enough in the picture to stand above the names
- `turned`: the same place of the lens, looking to the side by an angle
- `createShots.back`: the way back in: the new picture, still turned away, comes to rest
- `createShots.play.from`: where in the shot it starts
- `createShots.whip`: the camera swings away, change() puts another match there while everything is a blur, and it swings in from the other side. pair(): the two fighters after the change. A second whip before the change only changes what comes
- `createShots.update`: the phone was turned

## src/game/training.ts

- The training partner, and the boxes that show where a blow reaches.
- `createPartner.guards`: what the partner does and when they block are two choices. They block only while a blow or a shot is on its way, so they do not walk backwards all the time. "After a hit" shows what is a real combo. "Mixed" is decided once for each move while the partner is free, so a string is either open or closed and the player has to look.
- The partner holds the direction in the match before the step reads it, so a guard of the partner never counts as the fresh tap of a parry.
- `createPartner.grabs`: walks up, grabs and then waits about a second. `throwReach` less 6 cm, because both move in the same step.
- `createPartner.tape`: at most 600 steps, kept as towards and away, so it plays mirrored after the two have changed sides. Three quarters of a second of rest stand between two rounds of it.
- `coming`: the height of the next blow. A crouching partner stands up against one from above.
- `LOOK`: thin boxes over the picture: where a fighter can be hit, where a blow reaches, where a grab holds

## src/game/visits.ts

- `createVisit`:
  - The outer Arcade page owns the visit. No account, input sequence or room code crosses this bridge. A parent with no referrer can see a boot ping only, until it answers from a trusted origin.
  - omitted
- `createVisit.send`: Play continues when the host goes away.
- `createVisit.input`: Called on a confirmed tick only, from the local seat.
- `createVisit.tick`: `inMenu` is every place without a running fight, a pause included. It is kept apart from play: a page left open on the title would otherwise look like the favourite mode.
- `createVisit.choose`: the fighters somebody moved to, compared with what the choice offered (`state.offered`). Confirming the offered one is no choice. In two players both seats can choose, elsewhere the second name is the opponent.

## src/game/tally.ts

- `createTally`:
  - What a visit was spent on, sent as `play` beside the funnel: `m` seconds per mode, `f` fighters of this player (`n` fights, `s` seconds, `w` wins, `l` losses, `c` chosen), `o` opponents (`n` fights, `l` lost to them), `a` fights per arena. Zeros are left out. The Arcade keeps fixed lists of these names (`src/site/last-rites.ts` there), so a new fighter, arena or mode has to be added there too.
  - Only ids of kits and arenas, never a name, a room or an input.
- `createTally.start`: the first input in a fight, like `solos`. A fight nobody touched is no fight. Demo fights and replays have no mode and end here.
- `createTally.finish`: two people on one keyboard always win and lose together, so their fights have no result. A fight that was left has none either, so wins and losses can be fewer than fights.
- `createTally.spend`: both fighters of two players get the time, a mirror match counts once.

## src/game/ai-seer.ts

- `Hunch`: the computer reacts after 13 to 27 steps, too late for most blows. For Grok it sometimes senses a wind-up after 3 steps, more often for blows it has seen, with a rest of 6 to 10 seconds. That gives one and a half to two catches a match.

## src/game/flow-scout.ts

- The `watch` line: it only hears whether somebody with the same rules waits in the public queue, and holds no seat. It runs on a solo result and in the open world, never beside a search of one's own.
- `createScout.listen.end`: the relay closes it after two minutes with no reason, like a lost line. Whether it lived for a minute tells the two apart: an old line is renewed at once, a short one waits five seconds and then twice as long each time, up to a minute. `version` is final.
- `createScout.ready`: what the line said last. It counts only while the line is open, so nobody is sent into an empty queue by an old answer.
- In the open world a waiting opponent comes before the computer: the line offers **Opponent waiting: join** even beside the rival of the ladder.

## src/game/hall-rival.ts

- The next rival of the ladder, standing in the open world while the player is alone there. To the picture it is a guest like any other (`Guest`, drawn by `src/view/guests.ts`), only its steps come from here and not from the relay. Nothing about it is sent to anybody.
- It is never counted in "N fighters here", and its name always carries the word Computer.
- `createRival.come`: on the other side of the player, the farthest of twelve tries, so walking over is the first thing to do and Space cannot start a fight by accident.
- `createRival.update`: it trains, walks a few steps, and stops and turns as soon as the player is within `CLOSE`. It never walks up to anybody. `REACH` is where the line offers the fight.
- `createNetwork.wait`: a real player always comes first. On a phone only one guest has a body (`guests.most`), so the rival leaves for the first one who walks in. Somebody who has been silent for six seconds (`away`) is no company, then it comes back. Through a short break of the line it stays where it is, but it does not appear in one.
- `createNetwork.spar`: waits for `game.alone`, so the body in the hall is gone before the same fighter is loaded for the fight. A phone has no memory for both.
- `FlowState.hall`: this ladder fight began in the hall, so its result offers the way back. `quit` clears it.
- `createNetwork.look`: the rival is offered while the line to the relay is down too. A lost connection must not leave anybody with nothing to do.

## src/game/flow-search.ts

- The search for a public opponent, apart from what is played meanwhile. It owns the clock on the strip and the tries, `flow-network.ts` owns the line itself (`state.seek`).
- `createSearch.ended`: true when it tries again by itself. The relay closes a waiting line after five minutes with `timeout`: that one is renewed at once and the clock runs on. A lost line backs off from half a second to eight. `busy` is tried twice, because the relay needs a moment to notice that the old line of the same player is gone. `version` ends the search.
- `createSearch.found`: three seconds between the name and the duel. The relay allows 120 seconds for loading, so the notice costs nothing there.
- `createSearch.hide`: a hidden page draws nothing and cannot answer, so its line is closed. `wake` opens a new one and says whether there was something to resume. The clock runs on, because the player has waited the whole time.
- `createSearch.fresh`: the press that started the search must not count as the one that leaves for the computer.
- `createSearch.host`: a private room waits in the same place as a search (`state.seek`), and `state.room` holds its code. It is never renewed: a new room has a new code, and the link that was sent would be dead. For the same reason a hidden page keeps it. It is not the public queue, so no `visit.queue`, `visit.paired` or `visit.cancel` belongs to it.

## src/game/flow-practice.ts

- Free training: the choices of its page, the recording of the partner and the way back to the start positions.
- `createPractice.record`: the keys of the player move the partner and the player stands still. It ends with the key of the reset, with a pause, or after ten seconds. On glass the message goes away after a moment, because it stands over the pause button it points to.
- A training is not kept as a replay. A reset, a choice on the page and a recording change the match without a key that a replay could repeat.
- `createPractice.reset`: Space or View. With a direction held both go into that corner. The meter stays, everything else begins again.
- `createPractice.meet`: the same key challenges somebody in the hall. There is no hall in the training.

## src/game/flow-battle.ts

- `offered`: the finishers shown to the player. Where the cinema cannot play a finisher that only one kit has, the list of the style is offered and the choice is mapped to the same slot of it. The match keeps its own choice.
- `finish`: after EVENT HORIZON the loser is gone and `win_grok` follows, which keeps the loser hidden.
