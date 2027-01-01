# Notes on aside

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

Plain arithmetic that nobody has to see happen, on a second core. The page is busy for seconds while the game loads and while a fighter is made, and a phone has more cores than one. On a later visit these two jobs alone were a quarter of the whole wait.

What goes here: numbers in, numbers out. No document, no graphics card, no three.js. And it has to be worth the way: a job of a few milliseconds is not.

## src/aside/index.ts

- `createAside`: aside(job, ...given) gives a promise of the result, or of null when there is no second core: then whoever asked does it on their own. That happens where a browser has no workers, where a page is not allowed to start one, when its file does not arrive, when the job fails there, and when it breaks off in the middle. What is given is copied and not handed over, so it is still there then. late: ms after which nobody waits for a worker that does not come, silent: ms without an answer while somebody waits for one. The longest job takes one and a half seconds on a slow phone
- `createAside.helping`: whether there is one. Work that the page has to do alone has its place later, in the wait for the card
- `createAside.aside` keeps the job name and its arguments together. If the page cannot send a job, it stops the worker and releases everyone waiting. A reply for a finished job cannot extend the wait for another one.
- `result` expects a finite float for every pixel of a letter or every coordinate of a bone. A wrong type, size or value sends that job back to the page before it can spoil a texture or a pose.
- `aside`: the address of the worker has to stand there exactly like this, vite finds the file by it

## src/aside/worker.ts

- The first message carries id zero. The worker transfers the buffer it made. The page still has the original inputs if it needs to repeat the work.

## src/aside/distances.ts

- `distances`: how far every point is from the edge of the letters (positive inside), Felzenszwalb and Huttenlocher
- `distances.even`: a little smoothing takes the wobble of single points out

## src/aside/press.ts

- `press`: what of a bone looks out of the skin is pressed back under it, together with what lies around it, in four rounds. p: the points of all bones, changed in place, skin: the points of the skin as the body stands, ways: where its outside is, kin: to which limbs each of them belongs, so that a finger is not pressed by the thigh beside it. It is a row of steps, so that the page can breathe in between when it has to do it alone
