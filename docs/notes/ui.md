# Notes on ui

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/ui/arenas.ts

- The arenas on the title. The one that stands there is marked, and the mark glides to the next one when that has come. A line under the wanted one says how far it is.
- `createArenaTabs.onclick`: whoever has used a finger or the mouse goes on with the menu: the next Space belongs to that
- `createArenaTabs.onkeydown`: the title listens for these as well, to start a fight
- `createArenaTabs.set`:
  - here: the one that stands there, wish: the one that is on its way, or null, share: how far it is
  - the files come first, and nobody knows how long they take: the line creeps on meanwhile
- `createArenaTabs.size`: where the words are now: when the title comes, and after a change of the window

## src/ui/calls.ts

- The big announcements: round, fight, knockout, time, the finisher call. Type, light and motion, gone again quickly. call('round', { n }) or call('round1'), 'final', 'fight', 'ko', 'double', 'time', 'extra', 'firsthit', 'untouched' (or 'perfect'), 'finish', 'win' { name } the words after the last blow come a moment later and stand high, above the bodies: the blow and the fall belong to the picture small ones at the side of a fighter: 'counter', 'parry', 'punish', 'armour', 'tech', 'reversal', 'wall' with { side } Any other text is shown in capitals. The promise is kept when the word begins to leave.
- `BIG`: how: pour = molten steel runs into the letters, slam = it lands. size: share of the picture height
- `own`: only names that stand in the table, never what every object has by itself
- `createCalls.form`: high: how far above its place, small: the same in the smallest frame, where the choice of the finisher needs the top
- `createCalls.leave`: cut in two, the halves slide apart
- `createCalls.words`: every word of a fight as it will be cast at this size
- `createCalls.clear`: clear() takes every word away, clear('finish') only that one

## src/ui/controls.ts

- Our own controls. Nothing here is drawn by the browser, everything works with keys, pad, mouse and touch and has a role and a name. list({ label, items, onBack }) with items of these kinds act { text, note, go, fold } switch { text, value, change } slide { text, value 0..1, change } pick { text, options: [[value, label]], value, change } keys { text, values, change(player, code) } head { text, cells }
- `words`: words that change: the old one leaves upward while the new one arrives
- `words.now`: the one of the two that is to be read
- `turning`: the same for what is more than text: keys and a word. make() gives the parts, the same name changes nothing
- `mouse`: a mouse that only lies there chooses nothing, whatever moves in under it
- `keys`: one action, one key for each player; left and right choose which of them is changed
- `list.fold`: a row that is only there while it is wanted. unfold(name, on) makes room for it, the rows below move along. moved(): the list became longer or shorter

## src/ui/corners.ts

- First round on the same screen. Keep the keys at the outside edges so a list can grow shorter, change hands or turn around without moving the words sideways.
- `createCorners`: Let the completed line fade before its neighbour takes its place.

## src/ui/dom.ts

- `el`: Small helpers to build the page: el('div.name', { role: 'x' }, child, 'text')

## src/ui/facts.ts

- What the screens say about fighters and moves. The numbers come from the rules (src/sim/frames.ts plays every move once and counts), so they are always true.
- `plain`: THOUSAND CUTS as it is written in a line of text
- `lessons`: plays the moves of everybody once, one per step, so that the list of moves opens without a wait. Loading does not wait for it: `createUI.dark(false)` starts it when the game is there. Before, the loading picture stayed .2 s longer for it on a slow phone
- `strengths`: four strengths, 0 to 1, measured against the other fighters who can be chosen
- `button`: what to press for a move. A name with + is the version with fire, it has its own button
- `oddOne`: the odd one of a fighter, on back and special. Who has none shows what the special button does
- `introduced`: every fighter with one line and their odd move, for the pages of the loading picture. first: 0 to 1, with whom it begins, so that it is not always the same one. label: how a button is called here
- `SAYS`: what a skill does, in a few plain words. They come from the data of the move, the first line that fits says it, so a new skill has its words at once. A move nothing fits stays without
- `says`: the version with fire says only what the plain one does not
- `combos`: strings worth learning, from easy to hard: for each blow what to press. ^ is a jump, in the air nobody has to press up again
- `basics`: what every fighter can do, in one line each, in the order a new player needs it (the rules are in src/sim)

## src/ui/first.ts

- The first thing one sees: the game's own picture, a thin line of real progress, and the fire of the pour: its light flickers, embers rise. It stays until the live picture stands behind it. No imports, so it is there before everything else.
- Nothing here may ever stand still, and the page is busy for seconds while it is up. So every movement is worked out ahead and handed to the browser as an animation of transform or opacity only: the browser's own thread carries it on. That alone is not enough. A picture of the browser waits for everything in it that the graphics card still has to paint, and the card is busy with the game: one letter that changed, or the game's own canvas under this picture, held the line up for 1.6 s. So
  - nothing here is painted again once it stands. The pages that take turns are all there from the first moment and only fade. Embers and sparks are plain rectangles of one colour: the browser does not have to paint those at all
  - main.ts keeps the canvas and the interface out of the browser's pictures until the game is ready, see `createUI.dark`
- first = createFirst(element) first.at(share) work done, 0 to 1, never back first.count({ files, to }) the files the browser has finished first.tell(pages) what is worth knowing while one waits: each page is a list of lines, each line a list of nodes first.done(begin) the line ends, begin() is called, the picture fades and goes first.fail(text, again) something did not arrive
- `POUR`: width and height of the two pictures, and where the steel meets the mould in them, as shares
- `HOLD`: ms one page stands, FADE: ms in which it comes and goes
- `createFirst.tell.page`: a screen reader says the first page when it comes and finds the others beside it, also those that are faded out right now
- `turned`: where the clock of the pages goes when somebody taps: to the moment the page that stands there begins to leave. While it leaves a tap brings the next one at once
- `pageLook`: all pages have the same clock, and each has its own part of it
- `flight`: a spark as a throw with air in its way: it lies along its path and is longer the faster it is
- `run.from`: the moment it counts from, otherwise from the first picture that shows it
- `cover`: the same picture comes over the game before the page is loaded again, so the next page begins with what already stands there
- `createFire.strike`: a tap, a click or a key: sparks fly from there and the picture takes a small blow. The elements are there from the start and are used in turn
- `createFire.fit`: the picture fills the screen and is cut at the edges, so the pour lies elsewhere on every screen
- `createFirst.go`: from where the line is, as fast as it is, to the goal. Then it creeps on, slower and slower, towards a point it does not reach
- `createFirst.go.place`: nothing was heard for so long: on from here
- `createFirst.count`: files: so many will come, more of them make no jump. to: the share that is reached with the last one. It asks the browser which files are done. The `LoadingManager` of Three.js did that before: it hears of a model only when its loader is done with it, and never of scripts, recorded takes, fonts and sounds, so the bar was told 0 % for the first 7 of 16 seconds
- `watchFiles`: also the files from before the call. Only how many, never how big: in the arcade the game runs without an origin of its own, and there every size reads 0
- `FILED`: the share of the bar that belongs to the files, the rest is the rehearsal in front of the graphics card. Measured in the arcade in January 2027 at 25 Mbit/s: 103 files in 15.2 s, and they come evenly: 42 % of them at 40 % of the time, 48 % at 50 %, 67 % at 60 %, 91 % at 80 %. The rehearsal took the last 1.2 s, on a slow card it takes longer
- `createFirst.done`: the line needs .4 s to its end. Embers and pages would go on for ever, also without a page to be seen on. It stops counting files.

## src/ui/fit.ts

- `lineSizes`: both lines of a title get the same width. A box without room measures 0, and a phone did draw one: 0 divided by 0 made a canvas without size, and every title after it stayed unprepared

## src/ui/floor.ts

- The open world on the screen: a name over everybody's head and one line with what Space does right now. Both can be tapped as well.
- `LIFT`: names that would cover each other stand this much higher, in lines. No name goes above FREE, 0 top to 1 bottom of the picture: in the flat frames the pause button and the line are there
- `createFloorSigns`: free(left, top, right, bottom): no thumb needs this place, so a name there can be tapped labels(): what is written on the buttons right now

### Names

- `createFloorSigns.tag`: a name that changes its place at once (a body has come, or goes) glides there
- `createFloorSigns.names`: the one who can be challenged keeps the place right over the head, the others make room
- `createFloorSigns.names.full`: no room left under the fight display, or in the smallest box: this name waits until there is

- `createFloorSigns.tag.cpu`: a second line under the name says Computer. A name without it is a real player

### What the button does. The old line leaves upward while the new one arrives

- `goal`: what there is to do for somebody who is alone. Until the first steps are made it also says how to walk

- `createFloorSigns.set`: d: what createFloor().look() gives, with at: [x, y] of every name in the picture (0 to 1, y up), or null while there is nothing to show

## src/ui/search.ts

- One line under the clock while a search for an opponent runs, over whatever is played meanwhile: how long it has taken, whether the line is lost, and who was found. A tap cancels. It is not in the order of the menus: the pause menu has **Cancel search** for keys and gamepads.
- `createSearchStrip.set`: words change through `turning`, digits through `wheels`. Only a found opponent gives it a push.
- On touch it stands below the pause button (`--under`), in the smallest box beside it, and in the hall, where the pause button goes up, it goes up as well. Messages and prompts make room for it while `data-seek` is set. In the smallest box it always starts from the middle and runs to the right, with or without touch keys, so it glides to its place when the pause menu takes the keys away. Only the strip animates `top`: a message that goes low must not travel across the picture.
- `dial`: the first wheel of the minutes is empty below ten and takes no room there

## src/ui/forge.ts

- Casts words in steel: white-hot when they arrive, cooling from the edges in, cut in two when they leave, with sparks. One small WebGL canvas for the announcements and the logo. It draws only while a word is there.
- beside the letters there is only their shadow and their glow
- a part that stays in the fire: the blade of the logo
- `room`: what the steel mirrors: one big soft light above and a little to the left, a dark room below, a grey floor
- `lean`: the face is a hardly bent plate, the chamfers lean hard, the blade of the logo has a ridge
- `c`: hot steel shines by itself; what it mirrors comes back only when it is cold
- `createForge.drawn`: the drawn letters become two pictures on the graphics card: the letters, and the distance to their edges (src/aside/distances.ts). now() works the distance out here, for a word that is wanted at once. soon() hands it to the second core. A word with no room (zero width, so its px comes out 0) keeps px 1 at least: the steel shader divides by uPx, and 0 would fill the fragments with NaN until the word is cast again
- `createForge.back`: the graphics card was away and came back: every word has to be cast again
- `createForge.draw`: a word (or a block of lines that all get the same width) as two pictures: its letters and the distance to their edges. px: height of the type on screen, wide: the most it may take, lead: space between lines as a share of the type
- `createForge.word.s`: { heat, pour, sweep, fade, scale, x, y, cut, slide, open, light, dark, hot, t, seed }, places in css px from the middle of the canvas, y up
- `createFoundry`: The foundry holds every word that is on screen right now, each with its own springs, and draws them together. put({ text, px, wide, weight, gap, x, y, cut }, start) -> slot: { v (springs), t (seconds), spark(n, power), free() } keep([{ text, px, wide, ... }]) casts words ahead of time, one in each picture, so that no fight waits for a word
- `createFoundry.keep.alone`: without a second core one word after the other, each in its own piece of work
- `createFoundry.keep.bite`: ms of work in one picture. Without it one word each, so that nothing jumps while somebody plays
- `createFoundry.keep`: the words of an older size go, unless one is on screen right now

## src/ui/glyphs.ts

- Small signs drawn by hand (the typefaces have no arrows): directions, speaker, and the names of keys and pad buttons.
- `WAYS`: a sign for one step of an input: 'back', 'down', 'A' ... labels: what is written on the five buttons right now
- `keyed`: 'Press [Enter]' becomes words and a key. Arrows are drawn, the typefaces have none

## src/ui/coach.ts

- `createCoach`: what a lesson shows while it runs. Its own file, because it holds springs for the three marks, the key caps and every line.
- `createCoach.held`: a cap lights while its button is down, by the player or by the demonstration, so a press that the game did not hear is visible at once. A diagonal arrow needs both of its directions.
- `createCoach.show`: a right answer and a miss differ by their sign and not only by color. The class names avoid `name` and `said`, which have rules of their own in `ui.css`.
- The line of a running search stands below the panel during a lesson. For that the panel comes before it in the page (`.coach:not([inert]) ~ .seeking`).
- On glass the round pause button is away during a lesson (`touch.calm`). "Lessons" in the corner does the same, and the button lay under the text at 390 upright and 366x229.

## src/ui/hold.ts

- `createHold`: set(true) stops whoever comes to wait(), also somebody who starts only later: the letters may arrive after the game has asked for the pause

## src/ui/hud.ts

- The display during a fight: health with a trailing loss, meter, rounds won, time, names, combo count, short calls. Its sign for "this just changed" is heat: new things are white-hot and cool down to pale steel.
- `ACT`: what the rehearsal plays: time, then health, meter and rounds of both, and the count
- `createSide.watch`: the loss stays for a moment, then drains
- `createSide.drain`: no pause before the loss goes
- `createCombo`: the count of a combo, on the side of the one who lands it
- `createCombo.set`:
  - a short string is read at a glance and makes room for the next exchange, a long one stays a little
  - on the left the words follow the end of the number
- `createTags`:
  - short calls at the side of the one who earned them: counter, parry, armour
  - still without a word at the start: its least height in ui.css is one line
- `createHud.shown`: null: nobody has shown or hidden it yet
- `createHud.set`: the first values of a fight bring it
- `createHud.combo`: who lands a string of their own ends the one of the other
- `createHud.gone`: out of sight at once, as if nobody had asked for it yet
- `createHud.rehearse`:
  - A short fight behind the loading picture (index.ts makes all of it too faint to be seen); afterwards it is as if nobody had touched it, also when the pictures drawn for the shaders had brought the display already. What was asked for in the meantime comes right after: the game prepares its first match meanwhile and announces it, and a rehearsal that gave way to that would leave out nearly everything. It has to move: a browser builds one drawing program for every mixture of shape, gradient and half light, and stands still for up to a third of a second when it meets one for the first time. So flash, loss, meter and count run here as they do after a blow
  - once. It ran twice for a while, so that every bar changes on a surface that has been drawn before. Measured with a new browser in January 2027, phone and computer: after one round the first blows of the first fight hold no picture up either, and the title is there half a second sooner on every later visit
  - in a fight the loss begins to go half a second after the blow, when the flash has almost cooled. That is a drawing of its own

## src/ui/index.ts

- The interface: fight display, announcements and every screen. It shows what it is told and sends wishes through onAction(name, data). No rules of the game in here.
- onAction gets play { mode: 'ladder' | 'versus' | 'training' } chosen on the title hover { p1, p2, side } the fighters looked at in the choice skip {} a press on Skip, or Enter or Space while the names or an entrance are seen light, renew the light picture, or the one chosen in the settings: the page is loaded again, no data pick { p1, p2, mode } both fighters are chosen resume, restart, select, title, rematch from pause and result, no data set { name, value } sound, master, music, effects, voices, blood, camera, rumble, hints, quality 'auto' | 'full' bind { player, button, code } a key was changed train { name, value } dummy, guard, drill, refill, meter, boxes, numbers record, reset in the training, no data finisher { id } chosen with mouse or finger pause {} the touch button touch { held } the bits of the thumbs, the same as ui.touch.read() back { from } moves, settings, options, select moves, settings {} were opened arena { id } another arena was chosen on the title hint {} the cross at the hint that prompt(text) shows was pressed result(data) takes { who, names, rounds, rows, streak, best, line, next } and, when known, at: where the winner's face stands in the picture, 0 left to 1 right. The column then stands on the other side of it
- `createUI.OVER`: a screen over the fight borrows the place of the fight display and of the thumbs, and gives it back when it closes
- `createUI.away`: title, choice and result lie over a fight that nobody plays: what it wants to say is not shown. Settings and moves count as lying over a real fight, also when they were opened from the title: hits and words ask in addition whether the fight display is there
- `createUI.touch`: the hint lies above the thumbs, so its cross can be reached
- `createUI.skill`: Skip. Enter and Space do it too, for the names as well
- `createUI.count`: pictures a second, for whoever wants to see them (src/game/rate.ts). The digits roll
- `createUI.room`: the size of the window as it was measured last. To ask for it at every picture makes the browser work out the whole page each time
- `createUI.size.d`: reading text never gets smaller than 12 px. In a smaller window the logo, the names and the room around them go on with the window: --d
- `createUI.cast`: casts every word that can come at this size, one in each picture, so nobody ever waits for one. After a change of the window again
- `createUI.lit`: the cross: mouse, finger, the View button of a gamepad, or Tab and then Enter or Space. It grows and gets lighter while it is pointed at. Its keys never reach the fight, all others do
- `createUI.line`: another hint while one is still to be seen: the old line goes up, the new one comes from below, and the cross glides to where the new one ends
- `createUI.spot`: the hint stands as long as it is wanted. Only where a note needs its place it steps aside and comes back the places are those of the layout, where both come to rest, not where a spring holds them right now
- `createUI.plays`: For a rehearsal the interface lies over the loading picture, far too faint to be seen: a browser does not draw what is covered, and would meet every bar and gradient for the first time in the middle of a fight
- `createUI.dark`: while the game loads nothing of the interface is part of the browser's pictures, except in its own rehearsal: what is in there and not yet painted holds up the loading line with it (first.ts). Opacity 0 and not hidden: everything keeps its size and can be measured
- `createUI.rest`: the rehearsal stops for a moment and what it has shown last is on the screen: the game asks for all its shaders now, and a picture of the browser would wait for them
- `createUI.letters`: casts every word. If the window changes meanwhile they are cast again in the new size, and whoever waits goes on waiting. Not in warm: it is work for the page alone, and there is a long wait for the card later
- `createUI.warm`: builds and draws every screen once and plays a short fight on the display, in small pieces, one a picture. The display and the rest go on side by side, a good second in all. Start it as early as you can: once the shaders are built there are hardly any pictures. Wait for it before the first screen. room: gives the card time when it is more than three pictures behind. Always waiting until it is done made the rehearsal three seconds longer, and the game waits for it
- `createUI.update`: only for pages that make their pictures one by one (?still): moves everything on by so many seconds
- `createUI.hush`: the big words go away at once
- `createUI.letterbox`: black bars for a scene; the fight display and the thumbs step aside and come back
- `createUI.prompt`: stays until prompt('') or its cross takes it away
- `createUI.toast`: a note goes by itself. In a scene it stands in the lower black bar, never on the picture
- `createUI.title`: resultLine(text): the line under the big word of the result says something else, as long as it takes screens. title({ best }), select({ mode, p1, p2, mirror }), versus(a, b) with a = 'sable' or { who, name, line }, pause({ who, training }), result({ who, line, rounds, streak, best, rows: [[label, a, b]], tip: { text: 'Press [A]', why } })
- `createUI.arena`: the arenas on the title: { here, wish, share }, see arenas.ts
- `createUI.versus`: versus.skip() lets the names go at once
- `createUI.skip`: a press goes on: says so in the lower bar, with the key of the device
- `createUI.set`: the interface shows these values; the game keeps them. size: the share of the picture size that is drawn right now. Same names as in the 'set', 'train' and 'bind' actions, keys: [input.keys(0), input.keys(1)] as src/game/input.ts gives them
- `createUI.rate`: the number beside the fight, null takes it away
- `createUI.drill`: training: numbers of the last move, as frameData() of src/sim/frames.ts gives them ({ id, name, start, active, total, damage, hit, block }, with who), or false to hide them
- `createUI.floor`: the open world: createFloor().look() of src/game/floor.ts with a place in the picture for every name, or null
- `createUI.finishers`: finishers(FINISHERS[who], { face: -1 when the winner looks to the left, player: whose keys, restore: skip entrance after a pause }) finishers.remaining(fraction), finishers.step(id, n, done), finishers() hides them the fight display makes room for them; the next round or hud.show(true) brings it back
- `createUI`: the loading picture comes over everything, then the page may be loaded again

## src/ui/logo.ts

- The logo. LAST and RITES share one long T: a dagger, its hilt between the two bars, its blade below. Drawn with our own typeface, cast in steel by forge.ts.
- `shares`: where the stem of the T stands and how wide the letters run, as shares of the type size
- `plan`: width and height at a type size of 1
- `foot`: the part that is still hot: middle and half width of the stem, where the heat begins and where it is strongest, measured from the middle of the logo, y up

## src/ui/maker.ts

- Who built the game: one quiet line on the title, in the corner under the menu. It is a plain link and never a way into the fight.
- `createMaker`:
  - Open Web Arcade runs games in a frame that may not open pages. Its own script does it for them
  - the menu hears these keys everywhere on the page: on the line they belong to the line. Held down, they open one page, not many

## src/ui/mark.ts

- The one mark of what is chosen: a tight steel plate with dark letters. Its front edge runs ahead and its back edge follows, and letters are dark exactly where the plate lies.
- `MORE`: the layer of the plate reaches so far over the list on every side, otherwise the first and the last row cut its corners
- `pen`: the middle of the capitals of a word, measured from the top of its line, the way the browser sets it
- `marker`: host: the element the plate moves in (it has a position), items: the words it can lie on
- `marker.size`: where the words are now: after a change of size or of a word
- `marker.to.part`: [0, .5] lies on the left half only, when two plates share one word
- `marker.nudge`: it cannot go there: a short push against the wall
- `marker.flash`: just pressed: hot for a moment

## src/ui/nav.ts

- Turns keys, gamepads and pointers into a few wishes (up, down, left, right, ok, back) and hands them to the screen on top.
- `KEPT`: the browser or the system keeps these for itself, or closes the page with them
- `createNav.send`: a wish is carried out right after everybody else has seen the key: the one that closes a menu never reaches the fighters as a blow
- `createNav.down`:
  - the key that opened this screen
  - held down since the screen before, or since the row that asks for a key
- `createNav.seat`: the same seats as in src/game/input.ts: a single gamepad belongs to the second player, the first one has the better half of the keyboard
- `createNav.pads.all`: pulled out: its stick holds nothing any more
- `createNav.point`: whoever points somewhere else while a key is asked for does not want one any more
- `createNav.device.typed`: there is a keyboard, somebody has used it. use(device): what was used where this one does not listen, in the fight
- `createNav.set`: the screen that listens now, or null
- `createNav.aside`: what the View button of a gamepad does while no menu is open, or null. A button that is already held down does not count
- `createNav.next`: the next key goes to this one function: for choosing keys. null means it was called off

## src/ui/online.ts

- `createOnline`: Keep keyboard/gamepad navigation on the same controls a finger can tap.
- `createOnline.fill`: the two rows under the invite link share one line, or the last one falls off the smallest screen.

## src/ui/casting.ts

- `unseen`: measures something that is not shown: it gets its place in the layout for a moment, but no picture is made of it
- `casting`: a word cast in steel that stands where an element of the page stands. A list of words becomes one line, or, up to two words, a block with lines of the same width where the style says --block: 1
- `casting.spec`: what the foundry will be asked for, so it can be cast ahead of time
- `casting.hide`: leaves cut in two, or slides away (x)

## src/ui/sheet.ts

- `AWAY`: what leaves is gone before the next thing stands there
- `createSheet`: the frame every screen shares: a dark side that keeps text readable, a heading, a body
- `createSheet.cut`: away at once, as if it had never been there

## src/ui/screens.ts

- Title, pause, move list, settings, training, finisher prompt and result. Each screen knows how to come and how to leave; the flow of the game decides when.
- `createScreens.layer`: front lies over the thumbs, so a finger can choose a finisher by its name
- `createScreens.labels`: what is written on the buttons of a player right now, and the signs for a row of steps. Fingers have no button for the throw: it is light and medium together
- `createScreens.seen`: it may be asked for in the middle of its rehearsal

- `createScreens`: a keyboard has come since: with its keys
- `createScreens.words`: for the warm-up. words: a list of jobs, each gives what one screen casts at this size. rehearse: every screen is built and drawn once, too faint to be seen. What is in use already is left alone

### Title

- `createScreens.title.cast`: it comes out of the fire white-hot, cools down, and only the blade stays in the heat
- `createScreens.title.next`: the blade breathes, now and then sparks fall from it and light runs over the steel
- `createScreens.lighter`: a computer that cannot hold the full picture gets one press for the light one, where a fight stops anyway

### Pause

- `createScreens.pause.key`: beside Resume the key that does the same, of whatever is in the hands of the player

### Settings

- `createScreens.coarse`: only glass and no keyboard was ever touched: then there are no keys to choose
- `createScreens.pads`: a gamepad beside the phone. Some pages do not let a game ask
- `createScreens.settings.picture`: a phone has the light picture anyway. A computer gets it with the next start, because every texture and shader is another one
- `createScreens.settings.rate`: what the last fight really had

### Fight school

- `schoolScreen` (`school.ts`): Use the same focus, back, touch and pad handling as the pause menu. The way back from all lessons finds its row by name (`rowOf`), because the row of the next lesson is gone once all are passed.
- `schoolScreen.menu`: the next lesson that was not passed stands first and has the focus, so one press goes on. While a lesson is paused, `Resume lesson` stands before it and has the focus instead. The whole list is one step further.

### Result

- `createScreens.result.at`: where the winner's face stands in the picture, 0 left to 1 right. The column stands on the other side
- `createScreens.result.best`: the winner's numbers are bright, after a draw both
- `createScreens.result.tip`: { text, why }, what would have helped most in a lost fight, and the number it comes from
- `createScreens.result`:
  - next: what the first row says, note: who comes then
  - filled again while it stands there
  - the line under the big word says something else, as long as it takes
- `createScreens.result.room`: a line that is longer than the column takes two rows, and everything under it makes room

## src/ui/panels.ts

### Finisher choices, keys and time remaining

- `createPanels.show`:
  - face -1: the winner looks to the left, so forward is the left arrow. player: whose keys are shown, 0 or 1. teach: say how it is done
  - There may be only a few steps left after a pause. Allow a tap at once.
- `createPanels.step`: how many keys of which finisher are already right; done = this one happens: it goes to the middle, the other one and the time leave

### Numbers of the last move, in training

- `verdict` (`facts.ts`): the number behind "On block" as a sentence, for somebody who has never read one. Measured at 0.8 and 1.0 m with every pair of fighters: what is called safe was never hit back, what is called risky was hit back in more than half of all cases. The rest is pushed out of reach, so the sentence says "up close".
- `fastest`: the quickest ground blow of this opponent. The same move can be safe against one and risky against another.
- While a search for an opponent runs, the numbers make room for its line: one line down when upright, out of the window in the smallest one, where no other place is free.
- In the smallest window and upright the sentence stands under the numbers, because the combo drill or the top of the window is above them.

- `createPanels.rows`: the combo to learn. A row has every key three times, one over the other: to come, next, landed. So nothing changes its place and only light moves
- `createPanels.p`: it comes with the first move, not empty, and makes room for every screen

## src/ui/practice.ts

- The training page: what the partner does, when they block, and what is shown. One word for each choice, because six of them stand in one row at 793x446.
- The combos are numbers from 1 to 5, as in the drill itself. Names like sweep or air were wrong for fighters whose second or third combo is another one. One that was done has a tick.

## src/ui/moves.ts

The move list keeps focus on the selected fighter as the cards change. The scrollbar is shared with other long menus.

### The way back, for a finger or a mouse. Without it a phone could only leave a screen through the page around the game

- `scrollbar`: a thin line that shows how far a list is scrolled; the browser's own bar is hidden
- `scrollbar.look`: places at rest count: rows that still glide in would make every list look longer. The air at both ends belongs only to a list that goes on

## src/ui/select.ts

- Choosing fighters, and the moment before the fight. The middle stays free for the real bodies.
- `createSelect.names`: the row at the bottom: the names, and the plate of each player lying on one of them
- `createSelect.GO`: the button that goes on. Beside it the key that does the same, for whoever plays with keys or a gamepad
- `createSelect.press`: which key confirms: a gamepad has its own button once its player has touched it here
- `createSelect.skills`: the odd one of each fighter: its keys for whoever plays with them, and its name as the rules call it
- `createSelect.mark`: who fights the computer chooses one fighter, so one plate
- `createSelect.narrow`: a line that would need a third row is set in narrower letters instead
- `createSelect.aim`: the focus goes with the plate of the one who is choosing a browser gives no focus to what cannot be seen yet: then it is tried again
- `createSelect.turn`: the other one is taken
- `createSelect`:
  - a finger after a key, or the other way round
  - whoever is ready may also start for the other one, who has only one fighter left
- `createSelect.i`: alone, both halves of the keyboard belong to you; with two players each has their own
- `createVersus`: Two names thrown in from both sides, on two dark halves that meet along a slanted cut
- `createVersus.clear`: away with it at once, when something else is shown or a press goes on

## src/ui/spring.ts

- `live`: The one spring of the interface: real velocity and damping, solved exactly, so every picture rate gives the same movement. Nothing on screen changes its place, size or light without it. It writes transform and opacity only.
- `still`: ?still: nothing runs by itself, pictures are made one by one with drive(seconds)
- `turn`: the next picture is booked first, so whatever starts during this one never books a second
- `later`: later: do something after so many seconds of this clock. after: the same as a promise
- `picture`: the next picture; a page that nobody looks at goes on without pictures
- `SNAP`: how things move: f = swings a second, z = damping (1 = no overshoot)
- `order`: A set of named numbers that move together. `write(now)` gets them whenever they changed.
- `springs.to`: resolves when everything stands still. wait: it begins so many seconds later, unless something newer was said about the same names by then
- `move`: The same for one element: x y (px), xp yp (percent of itself), s sx sy (scale), r (degrees), k (slant), o (light)
- `wheels`: A number on wheels: every digit rolls to its place. `places` cells, empty ones fade away. align 'left' or 'right': the digits also close up to their real widths (call size() once the typeface is there), without it they keep fixed places
- `wheels.size`: measures the digits the way they are set. air: room between them, in sizes of the type
- `wheels.set`: returns how much narrower the number is than its cells, in px

## src/ui/touch.ts

- Thumbs: a stick under the left thumb, five buttons for the right one, several fingers at once. read() gives the same bits as the keys.
- `PLACES`: right and bottom of the corner, in button sizes
- `UPRIGHT`: Upright, the blows sit in two rows clear of the stick. Between Light and Medium still throws.
- `createTouch.spot`: All the names in one pass share the same measurement. Follow the moving button on the next pass, including the extra 8px hit area of .hold_::after.
- `createTouch.glow`: the fire button glows a little with one bar of the meter and strongly with all three
- `createTouch.under`: the buttons under a thumb: the nearest one, or light and medium together when it lies between them (that is the throw)
- `createTouch.down.fixed`: An arrow on the upright stick moves at once. A drag elsewhere still brings the stick to the thumb.
- `createTouch.none`: no finger on the glass any more, or the page is away: nothing may stay pressed, whatever the browser forgot to tell
- `createTouch.free`: is this place on the glass no thumb's? Something else that can be tapped (left, top, right, bottom) must not take a blow or a step away
- `createTouch`: Make room for the finisher choices. why: the pause button comes back when nobody needs its place any more
- `createTouch.ready`: how many bars are full, or true for all of them
- `createTouch.size`: how high the thumbs reach
