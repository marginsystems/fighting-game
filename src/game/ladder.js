// The way up for one player: opponents who get better and have habits of their own, and after the last one a run without an end.
import { chance } from '../math.js'
import { STYLE } from '../sim/moves.js'

// who stands on rung n (from 0): first the one a player always met first, then all others take turns. Nobody meets their own likeness
export const first = (who) => (STYLE[who] === 'sable' ? 'mako' : 'sable')
export const against = (who, n, roster) => { const all = [first(who), ...roster.filter((id) => id !== who && id !== first(who))]; return all[n % all.length] }

export const RUNGS = [
  { level: 1, style: 'even', hp: .85, name: 'First shift' },
  { level: 2, style: 'wall', hp: 1, name: 'The wall' },
  { level: 2, style: 'rush', hp: 1, name: 'No patience' },
  { level: 3, style: 'far', hp: .86, name: 'Long arms' },
  { level: 3, style: 'grab', hp: .9, name: 'Iron hands' },
  { level: 4, style: 'air', hp: 1, name: 'From above' },
  { level: 4, style: 'rush', hp: 1, name: 'Double shift' },
  { level: 5, style: 'even', hp: 1, name: 'The foreman' },
]
const EASE = .08, TRIES = 3          // a lost fight takes so much off the health this opponent starts with for the next try, so many times at most
const HABITS = ['even', 'rush', 'far', 'grab', 'wall', 'air']

// the opponent of rung n (from 0). Past the last one it goes on for ever: level 5, changing habits, a little tougher each time
export function rung(n, seed = 7) {
  if (n < RUNGS.length) return { n, last: n === RUNGS.length - 1, endless: false, ...RUNGS[n] }
  const more = n - RUNGS.length + 1, r = chance(seed + n * 13)
  return { n, last: false, endless: true, level: 5, style: HABITS[Math.floor(r() * HABITS.length)], hp: Math.min(1.5, 1 + more * .03), name: `Night ${more}` }
}

// one run: from the first fight until the first defeat. Afterwards one may try the same opponent again, but the streak starts over
// from, streak, falls: where it stood, after a reload
export function createRun({ memory, from = 0, streak = 0, falls = 0, score = () => {} }) {
  const run = {
    rung: from, streak, falls, over: false, best: memory.data.best, news: false,
    get foe() { const foe = rung(run.rung); if (!foe.endless) foe.hp -= EASE * Math.min(TRIES, run.falls); return foe },
    won() { run.streak++; run.rung++; run.falls = 0; run.news = run.streak > memory.data.best; memory.data.rung = Math.max(memory.data.rung, run.rung); if (run.news) memory.data.best = run.best = run.streak; memory.save() },
    lost() { run.falls++; run.end() },
    // the run ends: by defeat, or because the player goes back to the title
    end() { if (run.over) return; run.over = true; if (run.streak > 0) score(run.streak) },
    again() { run.streak = 0; run.over = false; run.news = false },
  }
  return run
}
// the arcade site keeps the best win streak
export const arcade = (value) => { try { globalThis.window?.OWA?.score?.(value, { unit: 'wins', board: 'streak' }) } catch { /* the site is not there */ } }
