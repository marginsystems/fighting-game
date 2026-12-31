// How many pictures wait in line in front of the graphics card. A browser lets a page send picture after picture to a card that is busy, on a Mac five of them at 25 a second: what a button does was seen a fifth of a second later,
// and whoever asks the card something (is this program there?) stands behind all of them. With three in the line the card never runs dry, and the picture shows what was pressed much sooner.
//   full()  true: leave this one out, the next one shows more recent keys. Asked once before every picture. Twice as many are too many for anybody: not every browser holds a page back by itself
//   sent()  after every picture
const MOST = 3, SLOW = 22, STUCK = 500          // SLOW: ms from picture to picture, on the whole, from where on the line is kept short. A machine that holds 60 has three there for a moment now and then, and gets no picture less for that.

export function createLine(gl, { most = MOST, clock = () => performance.now() } = {}) {
  const c = gl.getContext?.() ?? gl, way = []; let pace = 0, last = null; if (!c.fenceSync) return { full: () => false, sent() {}, get long() { return 0 } }
  let wait = STUCK, progress = 0, retry = false
  return {
    get long() { return way.length },
    full() {
      // A lost card returns null. A slow one still owns each picture until its mark answers.
      const count = way.length
      while (way.length && c.getSyncParameter(way[0], c.SYNC_STATUS) !== c.UNSIGNALED) c.deleteSync(way.shift())
      if (!way.length) wait = STUCK
      else if (way.length < count) {
        const now = clock()
        // Even a card that takes seconds per picture should finish before we try again.
        if (wait > STUCK) wait = Math.max(wait, now - progress + STUCK)
        progress = now
      }
      const full = way.length >= most && (pace > SLOW || way.length >= most * 2)
      retry = full && clock() - Math.max(last, progress) >= wait
      return full && !retry
    },
    sent() {
      const now = clock(); if (last !== null) pace += (Math.min(50, now - last) - pace) * .05; last = now
      const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!mark) return
      // After half a second without progress try one picture. Its mark covers the previous tail too.
      if (retry) { c.deleteSync(way.pop()); if (wait < 4000) wait *= 2 }
      if (!way.length) progress = now
      way.push(mark); c.flush()
    },
  }
}
