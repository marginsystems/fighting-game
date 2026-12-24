// Keeps 60 pictures a second on slow machines: the inner picture gets a little smaller, never the scene poorer (docs/parts/combat.md, "Quality by itself").
// A machine that holds 60 always keeps the full picture. So does one whose screen is simply slower: how fast the screen is gets measured first, while
// nothing is drawn. The player is told when the picture got smaller, and "Full" in the settings switches all this off.
const SLOW = 1 / 55, FINE = 1 / 58.5, STEP = .9, LEAST = .5, REST = 20, LOOK = 12

// apply(k): k = 1 full, .5 half the width and height. told(k): called once, when a smaller picture was needed and has helped
export function createQuality(apply, { sample = 45, told = () => {} } = {}) {
  let k = 1, fixed = null, times = [], rest = REST, slow = 0, calm = 0, room = 12, trial = false, last = 0, useless = 0, sleep = 0, spoken = false, look = LOOK, bare = [], pace = 0
  const set = (to) => { to = Math.round(Math.max(LEAST, Math.min(1, to)) * 1000) / 1000; times = []; slow = calm = 0; rest = trial ? 4 : REST; if (to === k) return false; k = to; apply(k); return true }
  const mean = () => { const s = times.sort((a, b) => a - b), n = Math.ceil(s.length * .92); let sum = 0; for (let i = 0; i < n; i++) sum += s[i]; times = []; return sum / n }          // single stops do not count
  return {
    get k() { return k }, get auto() { return fixed == null },
    // true for the first few pictures: draw nothing now, the time between them is the time of the screen
    get looking() { return look > 0 },
    // choice: auto, full or a number
    choose(choice) { fixed = choice === 'auto' ? null : choice === 'full' ? 1 : Number(choice) || 1; trial = false; last = useless = sleep = 0; room = 12; set(fixed ?? 1) },
    // real: seconds since the last picture
    tick(real) {
      if (look > 0) { look--; if (real > 0) bare.push(real); if (!look && bare.length > 5) pace = bare.sort((a, b) => a - b)[2]; return }
      if (fixed != null || !(real > 0) || real > .25) return          // a page that was away says nothing about the machine
      if (sleep > 0) { sleep--; return } if (rest > 0) { rest--; return }
      times.push(real); if (times.length < (trial ? 10 : sample)) return          // a larger picture that is too much is taken back after a sixth of a second
      const time = mean()
      if (time > Math.max(SLOW, pace * 1.12)) {
        calm = 0; if (trial) { trial = false; room = Math.min(160, room * 2); last = 0; set(k * STEP); return }          // more was too much: back, and try again much later
        if (++slow < 2) return          // one slow moment may be anything, two in a row are the machine
        if (last && time > last * .95) { if (++useless >= 2) { useless = 0; last = 0; sleep = 7200; set(1); return } } else useless = 0
        last = time; set(k * (time > 1 / 40 ? STEP * STEP : STEP))
      } else if (time < Math.max(FINE, pace * 1.05)) {
        if (k < 1 && !spoken) { spoken = true; told(k) } slow = 0; useless = 0; last = 0; trial = false; if (k < 1 && ++calm >= room) { trial = true; set(k / STEP) }
      } else slow = 0
    },
  }
}
