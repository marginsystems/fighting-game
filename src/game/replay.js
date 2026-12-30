// The tape of a fight: who, which rules, and the buttons of every step. Played back, the same fight happens again, blow for blow.
import { ROSTER, styleOf } from '../fighter/roster.js'
import { FIGHTERS, FREE } from '../sim/moves.js'
import { REVISION } from '../sim/match.js'

// changes with every number of the rules and with every revision of their code, so an old tape is known as old. Two players online must have the same one (online.js)
export const RULES = (() => { let h = 7; for (const c of JSON.stringify([REVISION, FIGHTERS, FREE])) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36) })()

// free: it was fought with the numbers of the free bodies   keys: [buttons left, buttons right, how many steps] one after the other. marks: [step, what] for everything the flow did to the match (start, fight, again, finished, fall)
export function createTape({ who, pair, rules, name = {}, free = false }) {
  const data = { v: 1, rules: RULES, who: [...who], ...(pair && { pair: [...pair] }), match: { ...rules }, free, name, steps: 0, keys: [], marks: [] }, k = data.keys
  return {
    data,
    step(a, b) { const n = k.length; if (n && k[n - 3] === a && k[n - 2] === b) k[n - 1]++; else k.push(a, b, 1); data.steps++ },
    // the entrances are not part of the fight: of the time before the first round only the last step stays, for buttons that are already held
    mark(what) { if (what === 'start' && !data.marks.length && data.steps > 1) { const now = k.slice(-3, -1); k.length = 0; k.push(...now, 1); data.steps = 1 } data.marks.push([data.steps, what]) },
  }
}

export function readTape(data) {
  if (typeof data === 'string') data = JSON.parse(data)
  const [a, b] = data?.who || []
  const whole = (n) => Number.isInteger(n) && n >= 0, marked = (d, i, all) => Array.isArray(d) && whole(d[0]) && typeof d[1] === 'string' && (!i || d[0] >= all[i - 1][0])
  if (data?.pair !== undefined && (!Array.isArray(data.pair) || data.pair.length !== 2 ||
    !data.pair.every((id, i) => ROSTER.includes(id) && styleOf(id) === data.who?.[i]))) throw new Error('Invalid fighter pair')
  if (data?.v !== 1 || !Array.isArray(data.keys) || !data.keys.every(whole) || !Array.isArray(data.marks) || !data.marks.every(marked) || !whole(data.steps) || !Object.hasOwn(FIGHTERS, a) || !Object.hasOwn(FIGHTERS, b) || (a === b && !data.pair)) throw new Error('this is not a tape of a fight')
  let step = 0, at = 0, left = data.keys[2] || 0, next = 0
  return {
    data, old: data.rules !== RULES,
    get over() { return step >= data.steps },
    // what the flow did before this step
    marks() { const out = []; while (next < data.marks.length && data.marks[next][0] <= step) out.push(data.marks[next++][1]); return out },
    // the buttons of this step
    keys() { if (step >= data.steps) return [0, 0]; while (left <= 0) { at += 3; left = data.keys[at + 2] || 1 } left--; step++; return [data.keys[at] || 0, data.keys[at + 1] || 0] },
  }
}
