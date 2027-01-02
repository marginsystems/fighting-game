type Numbers = Partial<Record<string, number>>

export interface Seats {
  quick?: boolean
  mine?: string[]
  foe?: string
  arena?: string
}

export interface Played {
  m: Numbers
  f: Partial<Record<string, Numbers>>
  o: Partial<Record<string, Numbers>>
  a: Numbers
}

interface Tally {
  readonly fighting: boolean
  sit(kind: string, seats?: Seats): void
  start(): void
  spend(ms: number): void
  rest(ms: number): void
  finish: (won: boolean) => void
  choose: (ids: string[]) => void
  report(): Played
}

interface Line {
  fights: number
  ms: number
  wins: number
  losses: number
}

const MODES: Partial<Record<string, string>> = {
  ladder: 'solo',
  versus: 'two',
  training: 'train',
  school: 'school',
  world: 'world',
  online: 'online',
}
const FIGHTS = ['ladder', 'versus', 'online']

const add = (to: Map<string, number>, id: string, n: number) => to.set(id, (to.get(id) ?? 0) + n)
const seconds = (ms: number) => Math.floor(ms / 1000)
const kept = (numbers: Record<string, number>): Numbers =>
  Object.fromEntries(Object.entries(numbers).filter(([, n]) => n > 0))
const table = (lines: Map<string, Line>, of: (line: Line, id: string) => Record<string, number>) =>
  Object.fromEntries(
    [...lines].map(([id, line]) => [id, kept(of(line, id))] as const).filter(([, n]) => Object.keys(n).length),
  )
const lineOf = (lines: Map<string, Line>, id: string): Line => {
  const line = lines.get(id) ?? { fights: 0, ms: 0, wins: 0, losses: 0 }
  lines.set(id, line)
  return line
}

export function createTally(): Tally {
  const modes = new Map<string, number>(),
    arenas = new Map<string, number>(),
    fighters = new Map<string, Line>(),
    foes = new Map<string, Line>(),
    chosen = new Set<string>()
  let kind = '',
    mine: Line[] = [],
    seats: Seats = {},
    fighting = false
  return {
    get fighting() {
      return fighting
    },
    sit(what, now = {}) {
      kind = what
      seats = now
      mine = []
      fighting = false
    },
    start() {
      if (!MODES[kind]) return
      mine = [...new Set(seats.mine)].map((id) => lineOf(fighters, id))
      if (!FIGHTS.includes(kind)) return
      fighting = true
      for (const line of mine) line.fights++
      if (seats.foe) lineOf(foes, seats.foe).fights++
      if (seats.arena) add(arenas, seats.arena, 1)
    },
    spend(ms) {
      const mode = MODES[kind]
      if (!mode) return
      add(modes, mode, ms)
      for (const line of mine) line.ms += ms
    },
    rest(ms) {
      add(modes, 'menu', ms)
    },
    finish(won) {
      if (!fighting) return
      fighting = false
      if (kind === 'versus') return
      for (const line of mine) line[won ? 'wins' : 'losses']++
      if (seats.foe && !won) lineOf(foes, seats.foe).losses++
    },
    choose(ids) {
      for (const id of ids) chosen.add(id)
    },
    report: () => ({
      m: kept(Object.fromEntries([...modes].map(([mode, ms]) => [mode, seconds(ms)]))),
      f: table(fighters, ({ fights, ms, wins, losses }, id) => ({
        n: fights,
        s: seconds(ms),
        w: wins,
        l: losses,
        c: Number(chosen.has(id)),
      })),
      o: table(foes, ({ fights, losses }) => ({ n: fights, l: losses })),
      a: Object.fromEntries(arenas),
    }),
  }
}
