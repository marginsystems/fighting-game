import type { Desk, Handle, PlayOptions } from './mixer.ts'
import type { Match } from '../sim/match.ts'
import type { Crowd } from './crowd.ts'
import type { SoundEvent } from './contracts.ts'
import type { Fight } from './fight.ts'
import type { Voice } from './voice.ts'
import { CINEMA } from '../sim/moves.ts'
import { HORIZON, horizonSounds } from './horizon.ts'
import { wreck, wrecks } from './machine.ts'
import { partOf } from './wear.ts'

interface Effect extends Pick<PlayOptions, 'db' | 'rate' | 'last' | 'from' | 'low'> {
  time?: number
  cry?: string
  crowd?: string
  wait?: number
  steps?: number
  every?: number
  at?: number[]
  odds?: number
  kind?: 'heavy' | 'light' | 'crush' | 'shout'
  quiet?: number
  after?: number
  x?: number
  level?: string
}
type Cue = [name: string, effect?: Effect]
type Moment = [at: number, name: string, effect?: Effect]
interface Delayed {
  at: number
  name: string
  e: Effect
}
type Mix = PlayOptions & Required<Pick<PlayOptions, 'at' | 'db' | 'rate' | 'pan'>>
type Sound = (options: Mix, effect: Effect, time: number, name: string) => void
const WORDS: [RegExp, string][] = [
  [/hammer.*(rise|raise|up|wind)|(rise|raise|wind).*hammer/, 'rise'],
  [/hammer.*releas|latch|lever/, 'latch'],
  [/press|hammer|crush/, 'press'],
  [/silen|hush|hold|nothing/, 'silence'],
  [/heart|pulse/, 'heart'],
  [/(rain|time|world|drop).*(stop|hang|still|freez|slow)|freez|bullet/, 'freeze'],
  [/(rain|time|world).*(start|go|run|fall|back|on$)|resum/, 'release'],
  [/drop|bead/, 'drops'],
  [/draw|unsheath/, 'draw'],
  [/sheath|holster/, 'sheathe'],
  [/open|apart|pieces|burst.*cut/, 'open'],
  [/quiet|last.*cut|final.*cut/, 'cut'],
  [/line|thin|slice|slash/, 'line'],
  [/cut|blade|knife/, 'line'],
  [/gore|blood|wet|rip|tear/, 'gore'],
  [/grab|grip|clutch|chok|throat/, 'grab'],
  [/wrap|coil/, 'wrap'],
  [/leap|jump/, 'leap'],
  [/hook/, 'hook'],
  [/drag|pull|scrape/, 'drag'],
  [/jam|catch|strain|stuck|squeal/, 'jam'],
  [/grind|chew|mangle/, 'grind'],
  [/gear|wheel|cog/, 'gears'],
  [/spark/, 'sparks'],
  [/door|gate|shut/, 'door'],
  [/fist|knock|pound|beat/, 'fists'],
  [/bell|ring|cast/, 'bell'],
  [/shatter|burst|explo|break.*(cast|steel|iron)/, 'burst'],
  [/fire|flame|blaze|furnace|roar|ignit/, 'blaze'],
  [/crane|hoist|winch|lift/, 'crane'],
  [/release|trigger/, 'latch'],
  [/rise|raise|wind/, 'rise'],
  [/bone|snap|crack|break|xray/, 'snap'],
  [/step|stomp|foot|walk/, 'stomp'],
  [/swell|charge|build/, 'swell'],
  [/whoosh|whip|pass|swing|kick|turn/, 'whip'],
  [/boom|impact|slam|hit|land|blow/, 'boom'],
  [/chain/, 'chain'],
]
export const CUES: Record<string, Cue[]> = {
  'lastlight.in': [['whip'], ['swell', { time: 1.05, db: -6 }]],
  'lastlight.quiet': [['freeze', { rate: 1.7, db: -3 }], ['heart']],
  'lastlight.draw': [['whip', { db: -3 }]],
  'lastlight.cut': [['cut'], ['silence', { time: 1.6 }]],
  'lastlight.sheath': [['sheathe']],
  'lastlight.open': [['release'], ['open', { cry: 'pain_heavy', crowd: 'gasp' }]],
  'steelmill.chain': [['chain']],
  'steelmill.whip': [['whip'], ['chain', { db: -4 }]],
  'steelmill.wrap': [['wrap']],
  'steelmill.yank': [
    ['wrap', { db: -7 }],
    ['drag', { last: 0.85, db: -2 }],
  ],
  'steelmill.ram': [['boom', { db: -5 }]],
  'steelmill.upper': [
    ['boom', { db: -8 }],
    ['swell', { time: 1.05, wait: 0.02 }],
  ],
  'steelmill.choke': [['grab', { db: 3 }]],
  'steelmill.ribs': [['snap']],
  'steelmill.lift': [
    ['grab', { db: -3 }],
    ['swell', { time: 0.85 }],
  ],
  'steelmill.leap': [['leap']],
  'steelmill.slam': [
    ['press', { crowd: 'roar' }],
    ['sparks', { db: -4, wait: 0.14 }],
  ],
  'throw.grab': [['grab']],
  'throw.break': [['snap', { db: -3, crowd: 'ooh' }]],
  'cuts.freeze': [['freeze'], ['draw', { wait: 0.3, db: -3 }]],
  'cuts.drops.1': [
    ['tour', { steps: 14, every: 0.393 }],
    ['strokes', { at: [0.77, 1.2, 1.55, 1.97, 3.1, 3.35, 3.57, 3.82] }],
    ['swell', { wait: 0.4, time: 4.1, db: -8 }],
  ],
  'cuts.line': [],
  'cuts.whip': [['twirl']],
  'cuts.open': [
    ['gore', { db: -4, cry: 'pain_heavy', crowd: 'gasp', odds: 1 }],
    ['open', { wait: 0.56, db: 2, crowd: '' }],
    ['boom', { wait: 0.56, db: -7 }],
    ['gore', { wait: 0.85, crowd: '' }],
    ['gore', { wait: 1.3, db: -4 }],
    ['fall', { wait: 1.95 }],
  ],
  'cuts.gore': [['gore'], ['spill', { wait: 0.35 }]],
  'breaker.whip.1': [['effort'], ['whip']],
  'breaker.whip.2': [
    ['whip', { db: -3 }],
    ['grab', { wait: 0.02 }],
  ],
  'breaker.whip.3': [['effort', { kind: 'shout' }], ['whip'], ['swell', { time: 0.85, db: -3 }]],
  'breaker.snap.1': [['blow', { kind: 'heavy' }], ['snap']],
  'breaker.snap.2': [['blow', { kind: 'heavy' }], ['snap']],
  'breaker.snap.3': [
    ['blow', { kind: 'light' }],
    ['snap', { db: 1 }],
  ],
  'breaker.boom': [
    ['floor', { cry: 'pain_heavy', crowd: 'ooh' }],
    ['boom', { db: -6 }],
    ['hiss', { wait: 0.08 }],
  ],
  'breaker.rise': [['hiss', { db: -6 }]],
  'breaker.latch': [
    ['latch', { db: 4 }],
    ['swell', { time: 1.12, wait: 0.06 }],
  ],
  'breaker.press': [
    ['press', { db: 2 }],
    ['boom', { db: -3 }],
    ['gore', { wait: 0.1, crowd: '' }],
    ['hiss', { wait: 0.3 }],
    ['spill', { wait: 0.7 }],
  ],
  'furnace.whip.1': [['sweep']],
  'furnace.hook.1': [['hook', { from: 0.3 }]],
  'furnace.hook.2': [['wrap', { db: -2 }]],
  'furnace.boom.1': [
    ['floor', { cry: 'pain_heavy' }],
    ['boom', { db: -7 }],
  ],
  'furnace.drag': [
    ['drag', { last: 1.55 }],
    ['march', { steps: 5, every: 0.3 }],
  ],
  'furnace.blaze.1': [['blaze', { low: 0, quiet: -2, cry: 'pain_light', after: 0.5, db: -3 }]],
  'furnace.whip.2': [['effort', { kind: 'shout' }], ['huge'], ['swell', { time: 0.9, db: -4 }]],
  'furnace.blaze.2': [['blaze', { low: 0, quiet: 0, after: 0.1, db: 2, crowd: 'gasp' }]],
  'furnace.boom.2': [
    ['blow', { kind: 'crush' }],
    ['boom', { db: -4 }],
  ],
  'furnace.fists.1': [['fists', { crowd: 'gasp', odds: 1 }]],
  'furnace.crane.1': [['crane'], ['hiss', { db: -5 }]],
  'furnace.crane.2': [['crane', { db: -3 }]],
  'furnace.bell.2': [['bell', { db: 2 }]],
  'furnace.bell.3': [['flick']],
  'furnace.grind': [['ticks', { time: 0.6, db: 4 }]],
  'furnace.door': [
    ['door', { db: 2 }],
    ['boom', { db: -3 }],
    ['hiss', { wait: 0.12 }],
  ],
  'furnace.burst': [
    ['burst', { db: 2 }],
    ['boom', { db: -3 }],
    ['cheer', { wait: 2.2 }],
  ],
  'gears.whip.1': [['scuff'], ['effort', { wait: 0.3 }]],
  'gears.whip.2': [['huge']],
  'gears.boom.1': [
    ['blow', { kind: 'crush', cry: 'pain_heavy', crowd: 'gasp' }],
    ['boom', { db: -5 }],
  ],
  'gears.boom.2': [
    ['floor', { cry: 'pain_heavy' }],
    ['snap', { cry: '', crowd: '' }],
  ],
  'gears.grind.1': [
    ['gears', { db: 3 }],
    ['strain', { db: -7 }],
  ],
  'gears.sparks': [['sparks', { db: -3 }]],
  'gears.latch': [['finger', { db: 4 }]],
  'gears.grind.2': [['grind'], ['boom', { db: -5 }], ['gears', { db: 4 }]],
  'gears.gore.1': [['gore', { crowd: '' }]],
  'gears.snap.1': [
    ['bite', { crowd: '' }],
    ['gore', { wait: 0.05, crowd: '' }],
  ],
  'gears.gore.2': [
    ['gore', { db: 2, crowd: '' }],
    ['bite', { wait: 0.05 }],
  ],
  'gears.snap.2': [
    ['bite', { db: 3 }],
    ['gore', { db: 3, wait: 0.06, crowd: 'roar' }],
    ['spill', { wait: 0.5 }],
  ],
  'gears.stomp': [['boot']],
  'enter_sable.swell': [
    ['swell', { db: 2 }],
    ['twirl', { wait: 0.1, db: 7 }],
    ['twirl', { wait: 0.48, db: 9 }],
  ],
  'enter_sable.draw': [
    ['grab', { db: 6 }],
    ['draw', { db: 5 }],
  ],
  'enter_sable.whip.2': [['effort'], ['huge']],
  'enter_sable.boom': [
    ['chest', { db: 9 }],
    ['boom', { db: 4 }],
    ['cheer', { wait: 0.6 }],
  ],
  'enter_sable.whip.3': [['air', { db: 3 }]],
  'enter_sable.stomp': [
    ['tread', { db: 7 }],
    ['stomp', { db: -4 }],
  ],
  'enter_mako.chain': [['chain'], ['hiss', { db: -4 }]],
  'enter_mako.stomp': [
    ['heavy', { db: 4 }],
    ['stomp', { db: -3 }],
    ['puddle', { wait: 0.03 }],
  ],
  'enter_mako.whip': [['sweep', { db: 2 }]],
  'enter_mako.bell': [
    ['steel', { db: 12 }],
    ['chest', { db: 8 }],
    ['bell', { db: 5 }],
    ['boom', { db: -2 }],
  ],
  'enter_mako.boom': [
    ['effort', { kind: 'shout' }],
    ['boom', { db: 2 }],
    ['hiss', { wait: 0.02, db: 6, x: -9 }],
    ['hiss', { wait: 0.09, db: 6, x: 9 }],
    ['cheer', { wait: 0.25 }],
  ],
  'win_sable.whip.1': [['whip'], ['twirl', { wait: 0.05, db: 1 }], ['walk', { wait: 0.64, steps: 4, every: 0.355 }]],
  'win_sable.whip.2': [['twirl', { db: 5 }]],
  'win_sable.grab': [
    ['grab', { db: 3 }],
    ['cheer', { wait: 0.4 }],
  ],
  'win_mako.whip.1': [['sweep']],
  'win_mako.press': [['chest', { db: 3 }], ['press'], ['hiss', { wait: 0.25 }]],
  'win_mako.whip.2': [
    ['sweep', { db: 1 }],
    ['effort', { kind: 'shout', wait: 0.12 }],
  ],
}
export const PLANS: Record<string, Moment[]> = {
  lastlight: [
    [2, 'lastlight.in'],
    ...[26, 38, 50, 60, 69, 77].map((f): Moment => [f - 3, 'line']),
    [84, 'snap', { db: -7 }],
    ...[90, 95, 100, 104].map((f): Moment => [f - 3, 'line']),
    [106, 'lastlight.quiet'],
    [141, 'draw'],
    [148, 'lastlight.draw'],
    [152, 'lastlight.cut'],
    [184, 'slide'],
    [200, 'lastlight.sheath'],
    [205, 'lastlight.open'],
  ],
  steelmill: [
    [5, 'steelmill.chain'],
    [26, 'steelmill.whip'],
    [34, 'steelmill.wrap'],
    [44, 'steelmill.yank'],
    [63, 'whip', { db: -2 }],
    [72, 'steelmill.ram'],
    [102, 'whip', { db: -2 }],
    [110, 'steelmill.upper'],
    [129, 'steelmill.choke'],
    [150, 'steelmill.ribs'],
    [170, 'steelmill.lift'],
    [186, 'steelmill.leap'],
    [196, 'steelmill.slam'],
  ],
  throwSable: [
    [2, 'throw.grab'],
    [8, 'whip', { db: -4 }],
    [32, 'whip', { db: -2 }],
  ],
  throwMako: [
    [2, 'throw.grab'],
    [44, 'whip', { db: -2 }],
    [52, 'throw.break'],
  ],
}
export const RECORDED: { cues: typeof CUES; plans: typeof PLANS; first: Record<string, number> } = {
  cues: {
    ...HORIZON,
    'enter_sable.whip': [['huge', { db: -3 }]],
    'enter_sable.stomp': [['alight'], ['boom', { db: -13 }], ['cheer', { wait: 0.8 }]],
    'enter_mako.hook': [['hiss', { db: -2 }], ['chain']],
    'enter_mako.stomp': [
      ['chest'],
      ['chest', { wait: 0.28 }],
      ['effort', { kind: 'shout', wait: 0.1 }],
      ['cheer', { wait: 0.3 }],
    ],
    'win_mako.stomp': [
      ['stomp', { db: -5 }],
      ['chain', { wait: 0.05 }],
    ],
    'lastlight.in': [['whip', { db: -3 }]],
    'lastlight.quiet': [['freeze', { rate: 1.7, db: -3 }], ['heart']],
    'lastlight.cut': [['cut'], ['gore', { wait: 0.06, cry: 'pain_heavy', crowd: 'gasp' }], ['silence', { time: 0.55 }]],
    'steelmill.chain': [['chain']],
    'steelmill.upper': [['boom', { db: -8 }]],
    'throw.break': [
      ['snap', { db: -5, crowd: 'ooh' }],
      ['floor', { db: -2 }],
    ],
    'cuts.drops': [['draw', { wait: 0.1 }]],
    'cuts.freeze': [
      ['freeze', { rate: 1.3 }],
      ['heart', { wait: 0.3 }],
    ],
    'cuts.line': [
      ['whip', { db: 1 }],
      ['line', { wait: 0.05, db: 2 }],
    ],
    'cuts.line.6': [
      ['whip', { db: 1 }],
      ['line', { wait: 0.05, db: 2 }],
      ['alight', { wait: 0.43 }],
    ],
    'cuts.sheathe': [['sheathe'], ['silence', { time: 0.4 }]],
    'cuts.open': [['release'], ['open', { db: 2, cry: 'ko', crowd: 'gasp' }], ['boom', { db: -7 }]],
    'cuts.gore': [
      ['gore', { wait: 0.3 }],
      ['gore', { wait: 1.95 }],
      ['fall', { wait: 2.1 }],
      ['gore', { wait: 2.5, db: -4 }],
      ['cheer', { wait: 3.8 }],
    ],
    'gears.whip': [
      ['blow', { kind: 'crush', cry: 'pain_heavy', crowd: 'gasp' }],
      ['whip', { db: -2 }],
      ['swell', { time: 1.8, wait: 0.05 }],
    ],
    'gears.gears': [['gears'], ['floor']],
    'gears.jam': [['jam'], ['sparks', { wait: 0.4 }], ['sparks', { wait: 1.4, db: -3 }]],
    'gears.gore': [
      ['gore'],
      ['gore', { wait: 0.45 }],
      ['whip', { wait: 0.86 }],
      ['fall', { wait: 1.5 }],
      ['spill', { wait: 1.55 }],
      ['cheer', { wait: 1.85 }],
    ],
    'furnace.hook': [
      ['grab', { db: 3, cry: 'pain_light', after: 0.01 }],
      ['swell', { time: 1.05, wait: 0.24 }],
      ['gasp', { wait: 0.7 }],
    ],
    'furnace.blaze': [
      ['blaze', { low: 0, quiet: 0, after: 0.05, db: 1 }],
      ['sparks', { wait: 0.3 }],
      ['sparks', { wait: 1.2 }],
    ],
    'furnace.silence': [
      ['silence', { time: 1.25 }],
      ['hiss', { wait: 0.1, db: -9 }],
    ],
    'furnace.bell': [['bell'], ['ticks', { wait: 0.3 }], ['effort', { kind: 'shout', wait: 1.4 }]],
    'furnace.burst': [
      ['burst', { db: 2 }],
      ['boom', { db: -3 }],
      ['cheer', { wait: 1.8 }],
    ],
    'gears.grind': [['grind'], ['boom', { db: -5 }]],
    'breaker.snap.1': [['blow', { kind: 'heavy' }], ['snap'], ['huge', { wait: 2.57 }]],
    'breaker.snap.2': [
      ['blow', { kind: 'crush', level: 'high' }],
      ['snap'],
      ['grab', { wait: 1.9, db: 3 }],
      ['effort', { kind: 'shout', wait: 2.55 }],
    ],
    'breaker.whip': [['whip'], ['swell', { time: 0.9 }]],
    'breaker.press': [
      ['floor', { cry: 'pain_heavy' }],
      ['boom', { db: -6 }],
    ],
    'breaker.latch': [
      ['latch', { db: 4 }],
      ['swell', { time: 0.92, wait: 0.04 }],
    ],
    'breaker.boom': [
      ['press', { db: 2 }],
      ['boom', { db: -3 }],
      ['hiss', { wait: 0.3 }],
    ],
    'breaker.gore': [
      ['gore', { wait: 0.1, crowd: '' }],
      ['spill', { wait: 0.7 }],
    ],
  },
  plans: {
    lastlight: [
      [2, 'lastlight.in'],
      [10, 'sweep'],
      [37, 'air'],
      [52, 'air'],
      [83, 'sweep'],
      [117, 'huge'],
      [156, 'lastlight.quiet'],
      [198, 'draw'],
      [225, 'air'],
      [230, 'lastlight.cut'],
      [262, 'fall'],
    ],
    steelmill: [
      [2, 'steelmill.chain'],
      [4, 'sweep'],
      [35, 'sweep'],
      [69, 'huge'],
      [84, 'steelmill.upper'],
      [105, 'grab', { db: 2 }],
      [117, 'sweep'],
      [132, 'grab'],
      [133, 'swell', { time: 0.87 }],
      [190, 'steelmill.slam'],
    ],
    throwSable: [
      [2, 'throw.grab'],
      [34, 'effort'],
      [53, 'sweep'],
      [62, 'throw.break'],
    ],
    throwMako: [
      [2, 'throw.grab'],
      [36, 'effort'],
      [62, 'sweep'],
      [70, 'throw.break'],
    ],
    gears: [
      [0.12, 'slide'],
      [0.74, 'scuff'],
      [1.05, 'huge'],
    ],
    furnace: [[0.72, 'effort']],
    breaker: [
      [0.1, 'effort'],
      [1.05, 'huge'],
    ],
  },
  first: { gears: 1.35, breaker: 1.35, horizon: 0.6 },
}
const PEOPLE: Record<string, Effect> = {
  hook: { cry: 'pain_heavy' },
  snap: { cry: 'pain_heavy', crowd: 'gasp', odds: 0.8 },
  jam: { cry: 'pain_heavy', after: 0.3 },
  grind: { cry: 'ko', crowd: 'gasp' },
  fists: { cry: 'pain_heavy', low: 560, quiet: -4, odds: 0.75, after: 0.12 },
  blaze: { cry: 'ko', low: 700, quiet: -4, after: 0.3 },
  open: { crowd: 'gasp' },
  press: { crowd: 'roar' },
  burst: { crowd: 'roar' },
  gore: { crowd: 'ooh', odds: 0.6 },
}

const ENTERS: Record<string, string> = {
  swell: 'enter_sable',
  whip: 'enter_sable',
  chain: 'enter_mako',
  hook: 'enter_mako',
}

export const NAMES = [
  'whip',
  'swell',
  'boom',
  'freeze',
  'release',
  'silence',
  'heart',
  'drops',
  'line',
  'cut',
  'open',
  'gore',
  'sheathe',
  'hook',
  'drag',
  'door',
  'blaze',
  'fists',
  'crane',
  'bell',
  'burst',
  'gears',
  'jam',
  'grind',
  'sparks',
  'rise',
  'latch',
  'press',
  'snap',
  'stomp',
  'chain',
  'draw',
  'slide',
  'grab',
  'wrap',
  'leap',
  'air',
  'sweep',
  'huge',
  'blow',
  'floor',
  'fall',
  'alight',
  'scuff',
  'twirl',
  'hiss',
  'chest',
  'ticks',
  'spill',
  'effort',
  'cheer',
  'gasp',
  'finger',
]
export const sense = (word: string): string | undefined => {
  const text = String(word).toLowerCase().split('.').pop() || ''
  return NAMES.includes(text) ? text : WORDS.find(([k]) => k.test(text))?.[1]
}

interface SceneSound {
  cue: (word: string, e: Effect, t: number) => void
  names: string[]
  readonly on: boolean
  readonly runs: boolean
  readonly first: number
  hear(...[name, e, t]: SoundEvent): boolean
  update(m: Match | null, t: number): void
}

export function createScene(M: Desk, fight: Fight, voice: Voice, crowd: Pick<Crowd, 'say'>): SceneSound {
  let plan: Moment[] | null = null,
    next = 0,
    id: string | null = null,
    beat: Handle | null = null,
    wheels: Handle | null = null,
    cued = false,
    told = false,
    rules = false,
    own = false,
    taken = false,
    side = 1,
    stopped = false,
    began = 0,
    loser = -1,
    match: Match | null = null,
    clock: ((t: number) => number) | undefined,
    count: Record<string, number> = {},
    queue: Delayed[] = [],
    pose = '',
    winner = 0,
    last: [string, number, Effect?] = ['', -1]
  const AROUND = ['music', 'crowd', 'place', 'body', 'cue'],
    back = (t: number, db: number, hold: number, home: number) => {
      for (const g of AROUND) M.duck(g, db, t, hold, home)
    }
  const calm = (t: number, fall = 0.25) => {
    M.stop(beat, t, fall)
    beat = null
  }
  const wake = (t: number, home = 0.5) => {
    if (!stopped) return
    stopped = false
    for (const g of AROUND) M.free(g, t, home)
  }
  const poser = () => (pose.startsWith('win_') ? winner : Math.max(0, fight.cast.indexOf(pose.split('_')[1])))
  const recorded = () => !!match?.scenes && match.scenes !== CINEMA
  const later = (at: number, name: string, e: Effect) => {
    queue.push({ at, name, e })
    queue.sort((a, b) => a.at - b.at)
  }
  function entry(word: string): Cue[] {
    const at = id || pose,
      key = word.includes('.') || !at ? word : `${at}.${word}`,
      n = (count[key] = (count[key] || 0) + 1)
    for (const table of taken ? [RECORDED.cues, CUES] : [CUES])
      for (const k of [`${key}.${n}`, key, word]) if (table[k]) return table[k]
    const fallback = sense(word)
    return fallback ? [[fallback]] : []
  }
  function cue(word: string, e: Effect, t: number) {
    if (word === last[0] && Math.abs(t - last[1]) < 0.02) return
    last = [word, t, e]
    if (!id && !pose) {
      pose = ENTERS[word] || ''
      taken = recorded()
    }
    if (!id && !taken && pose.startsWith('win_') && !Object.keys(count).length) voice.posed(t)
    if (own && !cued) {
      cued = true
      M.duck('cue', -9, t, 30, 0.8)
    }
    for (const [name, more] of entry(word))
      if (name) {
        const all = { ...more, ...e, db: (more?.db || 0) + (e.db || 0), x: more?.x ?? e.x }
        if (more?.wait && more.wait > 0.02) later(t + more.wait, name, all)
        else sound(name, all, t)
      }
  }
  function sound(name: string, e: Effect, t: number) {
    const pan = fight.pan(e.x ?? fight.centre),
      o: Mix = { at: t, group: 'scene', db: e.db || 0, rate: 0.97 + M.r() * 0.06, pan }
    if (e.last) o.last = e.last
    if (e.from) o.from = e.from
    if (wrecks(fight.kits[loser], name)) wreck(M, name, o)
    else SOUNDS[name](o, e, t, name)
    if (loser < 0) return
    const p = rules ? e : { ...PEOPLE[name], ...e },
      dead = rules && (match?.f?.[loser]?.hp ?? 1) <= 0
    if (p.cry)
      voice.cry(loser, dead ? 'ko' : p.cry, t, {
        rank: dead ? 6 : 5,
        odds: p.odds ?? 1,
        wait: p.after ?? 0.06,
        db: p.quiet || 0,
        low: p.low || 0,
      })
    if (p.crowd) crowd.say(p.crowd, t, { odds: p.odds ?? 1, wait: 0.3, rest: 1.5 })
  }
  const hard =
    (db: number, hold: number, home: number, up = 0): Sound =>
    (o, _e, t, name) => {
      calm(t)
      wake(t)
      back(t, db, hold, home)
      for (const h of M.live)
        if (h.group === 'scene' && !h.loop && h.name !== 'release' && h.at < t && h.end > t + 0.2) M.stop(h, t, 0.3)
      M.play(name, { ...o, db: o.db + up, pan: o.pan * 0.4 })
    }
  const SOUNDS: Record<string, Sound> = {
    ...horizonSounds(M),
    whip(o) {
      side = -side
      M.play('whip', { ...o, pan: -0.75 * side, to: 0.75 * side })
    },
    swell(o, e) {
      const s = e.time || 1.4,
        k = s < 1.25 ? 0 : s < 1.65 ? 1 : 2
      M.play('swell', { ...o, db: o.db - 4, take: k, rate: (M.length('swell', k) || s) / s, pan: 0 })
    },
    boom: hard(-14, 0.4, 0.7),
    open: hard(-18, 0.6, 1),
    press: hard(-22, 0.7, 1.2),
    burst: hard(-16, 0.5, 0.9),
    door: hard(-12, 0.35, 0.7),
    snap: hard(-17, 0.35, 0.7, 1.5),
    grind: hard(-14, 2, 0.8, 3.5),
    freeze(o, e, t) {
      stopped = true
      back(t + 0.15, -34, e.time || 9, 0.8)
      M.play('freeze', { ...o, pan: 0, rate: e.rate || 1 })
      M.play('ring', { ...o, at: t + 0.7 / (e.rate || 1), db: -4, pan: 0, rate: 1 })
    },
    release(o, _e, t: number) {
      calm(t)
      wake(t + 0.16)
      M.play('release', { ...o, pan: 0 })
    },
    silence(_o, e, t) {
      back(t, -34, e.time || 0.8, 0.5)
      for (const h of M.live) if (h.group === 'scene' && h !== beat && h.at < t && h.end > t + 0.2) M.stop(h, t, 0.22)
      wheels = null
    },
    heart(o, e) {
      if (!beat) beat = M.play('heart', { ...o, loop: true, rise: 0.02, pan: 0, rate: e.rate || 1 })
    },
    gears(o) {
      if (!wheels) wheels = M.play('gears', { ...o, loop: true, rise: 0.25 })
    },
    jam(o, _e, t) {
      if (wheels) {
        wheels.src.playbackRate.setTargetAtTime(0.45, t, 0.5)
        M.stop(wheels, t + 0.3, 1.6)
        wheels = null
      }
      back(t, -8, 2, 0.8)
      M.play('jam', { ...o, pan: o.pan * 0.5 })
    },
    chain(o) {
      M.play('chain', { ...o, group: 'body' })
      M.play('chain_air', { ...o, db: o.db - 3 })
    },
    cut(o, _e, t: number) {
      calm(t, 0.08)
      M.play('cut', { ...o, pan: 0 })
    },
    leap(o) {
      M.play('jump_mako', { ...o, db: o.db + 4 })
      M.play('whoosh_huge', { ...o, at: o.at + 0.05, db: o.db - 2, rate: o.rate * 1.1 })
    },
    air(o) {
      M.play('whoosh_light', o)
    },
    sweep(o) {
      M.play('whoosh_heavy', o)
    },
    huge(o) {
      M.play('whoosh_huge', o)
    },
    blow(o, e, t: number) {
      const k = e.kind === 'light' || e.kind === 'crush' ? e.kind : 'heavy',
        [db, hold] = { light: [-4, 0.1], heavy: [-11, 0.25], crush: [-17, 0.35] }[k]
      calm(t)
      wake(t)
      back(t, db, hold, 0.6)
      M.play(`blow_${k}`, { ...o, pan: o.pan * 0.5 })
      const w = fight.worn(loser),
        part = partOf(e.level)
      M.play(k === 'light' ? w[part] : w.big[part], { ...o, db: o.db - (k === 'light' ? 5 : 4) })
      M.play(fight.worn(1 - loser).tool, { ...o, db: o.db - 9, rate: 0.85 })
    },
    floor(o) {
      M.play('slam', { ...o, pan: o.pan * 0.6 })
      later(o.at + 0.34, 'debris', { db: -2 })
      later(o.at + 0.75, 'debris', { db: -8 })
    },
    fall(o) {
      M.play('fall', { ...o, db: o.db - 2 })
    },
    alight(o) {
      M.play('land_light', o)
      M.play('scuff', { ...o, at: o.at + 0.06, db: o.db - 5 })
    },
    tour(o, e) {
      for (let i = 0; i < (e.steps ?? 0); i++)
        later(o.at + 0.02 + i * (e.every ?? 0), 'tread', { x: e.x, db: i % 2 ? -1 : -2 })
    },
    tread(o) {
      M.play('step_sable', o)
      M.play('drops', { ...o, at: o.at + 0.05 + M.r() * 0.2, db: o.db + 1, pan: (M.r() - 0.5) * 1.2 })
    },
    strokes(o, e) {
      for (const s of e.at || []) {
        later(o.at + s - 0.06, 'air', { x: e.x, db: 1 })
        later(o.at + s, 'line', { x: e.x, db: 10 })
      }
    },
    twirl(o) {
      M.play('throw_blade', { ...o, db: o.db - 2 })
      M.play('blade_air', { ...o, at: o.at + 0.06, db: o.db - 6 })
    },
    hiss(o) {
      M.play('steam', { ...o, db: o.db - 2, rise: 0.03, last: 1.7, fall: 0.9 })
    },
    chest(o) {
      M.play('blow_light', { ...o, rate: 0.7, db: o.db - 3 })
      M.play('skin', { ...o, rate: 0.78, db: o.db - 4 })
    },
    spill(o) {
      M.play('gore', { ...o, rate: 1.2, db: o.db - 8 })
      M.play('splash', { ...o, at: o.at + 0.05, db: o.db - 5 })
    },
    march(o, e) {
      for (let i = 0; i < (e.steps ?? 0); i++)
        later(o.at + 0.02 + i * (e.every ?? 0), 'heavy', { x: e.x, db: i % 2 ? 1 : 0 })
    },
    heavy(o) {
      M.play(fight.foot(loser < 0 ? poser() : 1 - loser), { ...o, db: o.db + 2 })
    },
    puddle(o) {
      M.play('splash', o)
    },
    walk(o, e) {
      for (let i = 0; i < (e.steps ?? 0); i++)
        later(o.at + i * (e.every ?? 0), 'boots', { x: e.x, db: o.db + 4 - (i % 2) })
    },
    boots(o) {
      M.play(fight.foot(poser()), o)
    },
    steel(o) {
      M.play('steel', o)
    },
    strain(o) {
      M.play('grind', { ...o, last: 1.15, fall: 0.5, low: 1800 })
    },
    bite(o) {
      M.play('snap', { ...o, db: o.db + 1.5, pan: o.pan * 0.4 })
      M.play('boom', { ...o, rate: 1.5, db: o.db - 5, pan: 0 })
    },
    boot(o) {
      M.play('step_mako', { ...o, db: o.db + 5 })
      M.play('scuff', { ...o, at: o.at + 0.13, db: o.db - 3 })
      M.play('step_mako', { ...o, at: o.at + 0.3, db: o.db - 5, rate: 1.12 })
    },
    flick(o) {
      M.play('latch', { ...o, rate: 2, db: o.db - 3 })
      M.play('bell', { ...o, rate: 1.5, db: o.db - 9 })
    },
    ticks(o, e) {
      for (const [i, s] of [0, 0.36, 0.62, 0.82, 0.96, 1.07, 1.15].entries())
        later(o.at + (s * (e.time || 1.15)) / 1.15, 'tick', { db: o.db - 10 + i })
    },
    tick(o) {
      M.play('latch', { ...o, rate: 1.45 + M.r() * 0.4, pan: (M.r() - 0.5) * 0.8 })
    },
    effort(_o, e, t: number) {
      const who = id ? 1 - loser : poser()
      if (who >= 0) voice.cry(who, e.kind || 'effort_heavy', t, { rank: 4 })
    },
    cheer(_o, _e, t) {
      crowd.say('cheer', t, { wait: 0.05, rest: 2 })
    },
    gasp(_o, _e, t) {
      crowd.say('gasp', t, { wait: 0.05, rest: 2 })
    },
  }
  for (const n of [
    'drops',
    'line',
    'gore',
    'sheathe',
    'hook',
    'drag',
    'blaze',
    'fists',
    'crane',
    'bell',
    'sparks',
    'rise',
    'latch',
    'finger',
    'stomp',
    'draw',
    'slide',
    'grab',
    'wrap',
    'scuff',
    'debris',
  ])
    SOUNDS[n] = (o) => M.play(n, o)
  const over = (t: number) => {
    calm(t)
    wake(t)
    if (cued) M.free('cue', t, 0.4)
    cued = false
    if (wheels) {
      M.stop(wheels, t, 0.4)
      wheels = null
    }
    plan = id = null
    told = rules = own = false
    count = {}
    queue = []
    next = 0
    pose = ''
  }
  return {
    cue,
    names: NAMES,
    get on() {
      return !!id && !id.startsWith('throw')
    },
    get runs() {
      return !!id || !!pose
    },
    get first() {
      return (taken && id && RECORDED.first[id]) || 1.6
    },
    hear(...[name, e, t]: SoundEvent) {
      if (name === 'cue') {
        if (rules && plan && !told) {
          plan = plan.slice(next).filter(([, w]) => !w.includes('.'))
          next = 0
        }
        told = true
        cue(String(e.name).toLowerCase(), e, t)
      } else if (name === 'cinema') {
        over(t)
        id = e.id
        rules = true
        taken = !!e.len && !!CINEMA[id] && e.len !== CINEMA[id].len
        plan = (taken ? RECORDED.plans : PLANS)[id] || null
        began = t
        clock = e.clock
        loser = 1 - e.side
        M.duck('cue', -9, t, Math.max(0.3, (e.len || 80) / 60 - 0.5), 0.6)
      } else if (name === 'finisher') {
        const early = last
        over(t)
        id = e.id
        own = true
        taken = e.recorded ?? recorded()
        if (id === 'horizon' && !taken) id = 'furnace'
        plan = taken ? RECORDED.plans[id] || null : null
        began = t
        loser = 1 - e.side
        if (t - early[1] < 0.02) {
          last = ['', -1]
          cue(early[0], early[2] || {}, t)
        }
      } else if (name === 'cinemaEnd' || name === 'win' || name === 'round') {
        over(t)
        loser = -1
        if (name === 'win' && fight.cast[e.side] !== 'ranger') {
          pose = `win_${fight.cast[e.side]}`
          winner = e.side
          taken = recorded()
        }
      } else if (name === 'hit' && e.scene && e.last && id === 'lastlight') return true
      return false
    },
    update(m: Match | null, t: number) {
      match = m
      while (queue.length && queue[0].at <= t + 0.02) {
        const { at, name, e } = queue.shift()!
        sound(name, e, Math.max(at, t))
      }
      const now = own
        ? t - began
        : m
          ? m.cinema?.id === id
            ? m.cinema.t
            : -1
          : clock
            ? clock(t - began)
            : (t - began) * 60
      while (plan && next < plan.length && now >= plan[next][0]) {
        const [, name, e] = plan[next++]
        cue(name, e || {}, t)
      }
    },
  }
}
