// Keeps 60 pictures a second on slow machines: the inner picture gets a little smaller, never the scene poorer (docs/parts/combat.md, "Quality by itself").
// A machine that holds 60 always keeps the full picture. So does one whose screen is simply slower: how fast the screen is gets measured first, while
// nothing is drawn. A new size stops the picture for a moment, so a larger one is only tried while nobody fights. The settings show how large the picture is, and "Full" there switches all this off.
// It looks at 45 pictures at a time. A machine where nearly every picture is slow gets its answer after three quarters of a second instead: counted in pictures alone, one that draws ten a second played for twenty seconds at the wrong size.
const SLOW = 1 / 55, FINE = 1 / 58.5, STEP = .9, LEAST = .5, REST = 20, LOOK = 12, CRAWL = 1 / 40, FEW = 10, STOP = .05

// apply(k): k = 1 full, .5 half the width and height. told(k): called once, when a smaller picture was needed and has helped. weak(): called once, when no size is small enough for this machine
export function createQuality(apply, { sample = 45, told = () => {}, weak = () => {} } = {}) {
  let k = 1, fixed = null, times = [], rest = REST, slow = 0, calm = 0, room = 12, trial = false, last = 0, useless = 0, good = 1, back = 0, sleep = 0, young = 0, spoken = false, given = false, look = LOOK, bare = [], pace = 0, dull = 0, sum = 0, crawls = false
  const empty = () => { times = []; dull = sum = 0 }
  const set = (to) => { to = Math.round(Math.max(LEAST, Math.min(1, to)) * 1000) / 1000; empty(); slow = calm = 0; rest = trial ? 4 : crawls ? 5 : REST; if (to === k) return false; k = to; apply(k); return true }
  // single stops do not count, and among good pictures none counts for more than STOP. Where all are slow they count as they are: cut to the same length, .09 s and .06 s would look as if a smaller size had not helped
  const mean = () => { const s = times.map((t) => (crawls ? t : Math.min(t, STOP))).sort((a, b) => a - b), n = Math.ceil(s.length * (crawls ? .75 : .92)); let all = 0; for (let i = 0; i < n; i++) all += s[i]; empty(); return all / n }
  const tell = (time) => { if (!given && time > 1 / 45) { given = true; weak() } }          // below 45 a second and nothing left to try
  return {
    get k() { return k }, get auto() { return fixed == null },
    // true for the first few pictures: draw nothing now, the time between them is the time of the screen
    get looking() { return look > 0 },
    // choice: auto, full or a number
    choose(choice) { fixed = choice === 'auto' || choice === 'light' ? null : choice === 'full' ? 1 : Number(choice) || 1; trial = false; last = useless = sleep = back = young = 0; good = 1; room = 12; set(fixed ?? 1) },
    // real: true seconds since the last picture, however long. free: nothing happens right now that a stop would disturb
    // busy: a fighter who was chosen is being made, or gets his bones. That slows every machine down for a second or two and says nothing about it: a phone that holds 60 began its fight with half of the picture
    tick(real, free = true, busy = false) {
      if (look > 0) { look--; if (real > 0) bare.push(real); if (!look && bare.length > 5) pace = bare.sort((a, b) => a - b)[2]; return }
      if (fixed != null || !(real > 0)) return; if (busy) { empty(); slow = 0; crawls = false; rest = Math.max(rest, REST); return }
      if (back && free) { const to = back; back = 0; set(to); return } if (young > 0) young--; if (sleep > 0) { sleep--; return } if (rest > 0) { rest--; return }
      times.push(Math.min(real, 1)); sum += real; if (real > CRAWL) dull++; crawls = dull >= FEW && dull > times.length * .8
      if (times.length < (trial ? 10 : sample) && !(crawls && sum >= sample / 60)) return          // a larger picture that is too much is taken back after a sixth of a second
      const time = mean()
      if (time > Math.max(SLOW, pace * 1.12)) {
        calm = 0; if (trial) { trial = false; room = Math.min(160, room * 2); last = 0; set(k * STEP); return }          // more was too much: back, and try again much later
        if (++slow < 2) return          // one slow moment may be anything, two in a row are the machine
        if (last && time > last * .95) { if (++useless >= 2 && k <= LEAST) { useless = 0; last = 0; sleep = 7200; back = good; tell(time); return } } else { useless = 0; good = k }          // smaller did not help, down to the smallest (a screen that waits shows no gain until a whole picture is saved): back to the last size that did, as soon as nobody fights
        if (young > 0) { young = 0; room = Math.min(160, room * 2) }          // the larger picture only held as long as nobody fought
        last = time; if (k <= LEAST) tell(time); set(k * STEP ** (time > 1 / 25 ? 3 : time > 1 / 40 ? 2 : 1))
      } else if (time < Math.max(FINE, pace * 1.05)) {
        if (k < 1 && !spoken) { spoken = true; told(k) } slow = 0; useless = 0; last = 0; trial = false; if (k < 1 && ++calm >= room && free) { trial = true; young = 1500; set(k / STEP) }
      } else slow = 0
    },
  }
}
