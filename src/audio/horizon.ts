import type { Desk, Handle, PlayOptions } from './mixer.ts'
import type { RECORDED } from './scene.ts'

type Cues = typeof RECORDED.cues
type Mix = PlayOptions & Required<Pick<PlayOptions, 'at' | 'db' | 'rate' | 'pan'>>

const STEPS = [0, 2, 4, 7, 9, 12]

export const HORIZON: Cues = {
  'horizon.swell': [
    ['servo', { db: 2 }],
    ['chime', { db: -10 }],
    ['swell', { time: 0.6, db: -3 }],
  ],
  'horizon.freeze': [['freeze', { rate: 1.4, db: -3 }]],
  'horizon.open': [
    ['rumble', { db: -3 }],
    ['heart', { wait: 0.3, db: -4 }],
  ],
  'horizon.crane': [
    ['servo', { db: 0, rate: 0.8 }],
    ['swell', { time: 1.0, db: -3 }],
    ['glass', { db: -4, cry: 'pain_light', crowd: 'gasp' }],
  ],
  'horizon.whip': [['sweep', { db: -6 }]],
  'horizon.whip.6': [['huge', { db: -4 }]],
  ...Object.fromEntries(
    STEPS.slice(0, 5).map((n, i): [string, Cues[string]] => [
      `horizon.boom.${i + 1}`,
      [
        [
          'blow',
          {
            kind: 'heavy',
            db: -4 + i * 0.6,
            cry: i % 2 ? 'pain_light' : 'pain_heavy',
            crowd: i === 2 ? 'ooh' : '',
          },
        ],
        ['chime', { rate: 2 ** (n / 12), db: -15 }],
        ['glass', { wait: 0.04, db: -8 }],
      ],
    ]),
  ),
  'horizon.boom': [
    ['blow', { kind: 'crush', db: -2, cry: 'pain_heavy', crowd: 'gasp' }],
    ['snap', { cry: '', crowd: '', db: -7 }],
    ['glass', { wait: 0.05, db: -5 }],
  ],
  'horizon.charge': [
    ['servo', { db: 4, rate: 1.1 }],
    ['ticks', { time: 0.32, db: 0 }],
    ['swell', { time: 0.4, db: -3 }],
  ],
  'horizon.grab': [['clench'], ['cut', { db: -4 }], ['rumble', { db: -9 }]],
  'horizon.snap': [
    ['burst', { db: -4, crowd: 'gasp', cry: 'ko', low: 900 }],
    ['glass', { db: 0 }],
    ['glass', { wait: 0.18, db: -4 }],
    ['swell', { time: 0.7, db: -5 }],
  ],
  'horizon.silence': [['silence', { time: 0.4 }]],
  'horizon.burst': [
    ['release', { db: -3 }],
    ['burst', { db: 0 }],
    ['rumble', { db: -3 }],
    ['chime', { rate: 0.6, db: -10, wait: 0.05 }],
    ['cheer', { wait: 1.2 }],
  ],
  'horizon.stomp': [['stride']],
}

export function horizonSounds(M: Desk): Record<string, (o: Mix) => Handle | null> {
  const servo = (o: Mix, at = o.at) => {
    const h = M.play('crane', {
      ...o,
      at,
      from: 0.6,
      rate: 1.3 * o.rate,
      last: 0.5,
      rise: 0.03,
      fall: 0.1,
      high: 350,
      low: 5000,
    })
    h?.src.playbackRate.setTargetAtTime(1.9 * o.rate, at, 0.15)
    return h
  }
  return {
    servo: (o) => servo(o),
    clench: (o) => {
      M.play('steel', { ...o, db: o.db - 8, rate: 0.8 * o.rate })
      return M.play('latch', { ...o, db: o.db - 4, rate: 0.9 * o.rate })
    },
    stride: (o) => {
      servo({ ...o, db: o.db - 8, rate: 0.9 })
      M.play('step_mako', { ...o, at: o.at + 0.45, db: o.db - 4 })
      M.play('steel', { ...o, at: o.at + 0.1, db: o.db - 16, rate: 0.7 })
      return M.play('step_mako', { ...o, at: o.at + 0.1, db: o.db - 3 })
    },
    chime: (o) => M.play('bell', { ...o, rate: 1.6 * o.rate, high: 600, last: 1.2, fall: 0.6 }),
    glass: (o) => M.play('debris', { ...o, rate: 1.65 * o.rate, high: 1300, last: 0.7, fall: 0.3 }),
    rumble: (o) => {
      M.play('boom', { ...o, db: o.db - 5, rate: 0.7, pan: o.pan * 0.4, low: 900 })
      return M.play('quake', { ...o, db: o.db - 8, rate: 0.8, low: 1200, last: 2.2, fall: 1 })
    },
  }
}
