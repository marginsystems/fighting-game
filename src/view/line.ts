// @ts-nocheck
const MOST = 3,
  SLOW = 22,
  STUCK = 500

export function createLine(gl, { most = MOST, clock = () => performance.now() } = {}) {
  const c = gl.getContext?.() ?? gl,
    way = []
  let pace = 0,
    last = null
  if (!c.fenceSync)
    return {
      full: () => false,
      sent() {},
      get long() {
        return 0
      },
    }
  let wait = STUCK,
    progress = 0,
    retry = false
  return {
    get long() {
      return way.length
    },
    full() {
      const count = way.length
      while (way.length && c.getSyncParameter(way[0], c.SYNC_STATUS) !== c.UNSIGNALED) c.deleteSync(way.shift())
      if (!way.length) wait = STUCK
      else if (way.length < count) {
        const now = clock()
        if (wait > STUCK) wait = Math.max(wait, now - progress + STUCK)
        progress = now
      }
      const full = way.length >= most && (pace > SLOW || way.length >= most * 2)
      retry = full && clock() - Math.max(last, progress) >= wait
      return full && !retry
    },
    sent() {
      const now = clock()
      if (last !== null) pace += (Math.min(50, now - last) - pace) * 0.05
      last = now
      const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
      if (!mark) return
      if (retry) {
        c.deleteSync(way.pop())
        if (wait < 4000) wait *= 2
      }
      if (!way.length) progress = now
      way.push(mark)
      c.flush()
    },
  }
}
