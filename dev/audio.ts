// @ts-nocheck
import { beginMove } from '../src/sim/attack.ts'
import { createAudio, load } from '../src/audio/index.ts'
import { createEvents } from '../src/events.ts'
import { renderMatch, renderTape, renderSound, toWav } from '../src/audio/render.ts'
import { silentGame } from '../src/audio/silent.ts'
import { NAMES } from '../src/audio/scene.ts'

const events = createEvents(),
  audio = createAudio(events, { muted: false }),
  main = document.querySelector('main'),
  note = document.getElementById('note'),
  keys = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('')
const row = (title) => {
  const s = document.createElement('section')
  s.innerHTML = `<h2>${title}</h2><div class="row"></div>`
  main.append(s)
  return s.lastChild
}
const button = (to, label, fn, key = '', shift = false) => {
  const b = document.createElement('button'),
    run = async () => {
      b.classList.add('on')
      audio.wake()
      await audio.ready
      fn()
      setTimeout(() => b.classList.remove('on'), 140)
    }
  b.innerHTML = (key ? `<i>${shift ? 'Shift ' : ''}${key}</i>` : '') + label
  b.onclick = run
  if (key)
    addEventListener('keydown', (e) => {
      if (e.code === (/\d/.test(key) ? 'Digit' : 'Key') + key.toUpperCase() && e.shiftKey === shift && !e.repeat) run()
    })
  to.append(b)
  return b
}
const send = (list) => () => list.forEach(([ms, name, data]) => setTimeout(() => events.send(name, data), ms))
const hit = (kind, side = 1, more = {}) => [
  'hit',
  {
    x: side ? 0.6 : -0.6,
    y: 1.3,
    dmg: { light: 34, solid: 60, heavy: 100, crush: 130, lash: 30 }[kind],
    side,
    by: 1 - side,
    kind,
    dir: side ? 1 : -1,
    level: 'mid',
    ...more,
  },
]
const swing = (who, move, side = 0) => [
  'swing',
  { who, side, move, x: side ? 0.6 : -0.6, y: 1, level: { A: 'light', B: 'solid', C: 'heavy' }[move], special: false },
]
const real = (side, move, gap) => {
  const events = createEvents(),
    list = [],
    steps = [],
    game = silentGame({ who: ['sable', 'mako'], events }),
    m = game.match
  let t = 0,
    began = 0,
    end = 0
  for (let i = 0; i < 400 && m.phase !== 'fight'; i++) game.tick(1 / 60)
  const clock = (s) => {
    let i = steps.findIndex((k) => k[0] > s)
    if (i < 0) i = steps.length - 1
    const p = steps[Math.max(0, i - 1)],
      q = steps[i]
    return q[0] > p[0] ? p[1] + (q[1] - p[1]) * Math.min(1, (s - p[0]) / (q[0] - p[0])) : q[1]
  }
  events.on('*', (e, name) => {
    if (name === 'cinema') began = t
    if (name === 'cinemaEnd') end = t
    list.push([t * 1000, name, name === 'cinema' ? { ...e, clock } : { ...e }])
  })
  const f = m.f[side],
    o = m.f[1 - side]
  f.x = f.prevX = side ? 0.6 : -0.6
  o.x = o.prevX = f.x + (side ? -gap : gap)
  f.meter = 3
  beginMove(m, f, move)
  while (t < 14 && !(end && t > end + 0.3)) {
    t += 1 / 60
    game.tick(1 / 60)
    if (m.cinema) steps.push([t - began, m.cinema.t])
  }
  return list
}
const last = (id, who, name, list) => {
  const events = createEvents(),
    out = [[0, 'finisher', { id, who, side: 0, name }]],
    game = silentGame({ who: who === 'sable' ? ['sable', 'mako'] : ['mako', 'sable'], events })
  let t = 0
  for (let i = 0; i < 400 && game.match.phase !== 'fight'; i++) game.tick(1 / 60)
  if (!game.cinema?.has?.(id))
    return [
      ...out,
      ...list.map(([s, n, more]) => [s * 1000, 'cue', { name: n, x: 0.6, ...more }]),
      [(list.at(-1)[0] + 2.5) * 1000, 'win', { side: 0, who, perfect: false }],
    ]
  events.on('cue', (e) => out.push([t * 1000, 'cue', { ...e }]))
  game.cinema.play(id, 0, game.match)
  while (t < 30 && game.cinema.active) {
    t += 1 / 60
    game.tick(1 / 60)
  }
  return [
    ...out,
    [t * 1000, 'cinemaEnd', { id, side: 0, own: true }],
    [t * 1000 + 100, 'win', { side: 0, who, perfect: false }],
  ]
}
const taken = (id, side, end, list) => [
  [0, 'finisher', { id, side, recorded: true }],
  ...list.map(([s, n]) => [s * 1000, 'cue', { name: n, x: side ? -0.6 : 0.6 }]),
  [end * 1000, 'cinemaEnd', { id, side, own: true }],
  [end * 1000 + 100, 'win', { side }],
]
const takenSuper = (id, side, len, end, hits, cues) => {
  const on = 300,
    steps = [
      [0, 0],
      ...hits.flatMap(([s, f, , hold]) => [
        [s, f],
        [s + hold, f + 0.1],
      ]),
      [end, len],
    ],
    clock = (s) => {
      const i = Math.max(
          1,
          steps.findIndex((k) => k[0] > s),
        ),
        p = steps[i - 1],
        q = steps[i] || p
      return q[0] > p[0] ? p[1] + (q[1] - p[1]) * Math.min(1, (s - p[0]) / (q[0] - p[0])) : q[1]
    }
  return [
    [0, 'super', { who: side ? 'mako' : 'sable', side, x: 0 }],
    [on, 'cinema', { id, side, x: 0, face: 1, len, clock }],
    ...hits.map(([s, , kind], n) => [
      on + s * 1000,
      'hit',
      {
        x: 0.5,
        y: 1.2,
        dmg: 40,
        side: 1 - side,
        by: side,
        kind,
        dir: 1,
        level: 'mid',
        scene: id,
        n,
        last: n === hits.length - 1,
      },
    ]),
    ...cues.map(([s, n]) => [on + s * 1000, 'cue', { name: n, x: 0.5 }]),
    [on + end * 1000, 'cinemaEnd', { id, side }],
  ].sort((a, b) => a[0] - b[0])
}
export const moments = {
  'light blow': [
    [0, ...swing('sable', 'A')],
    [83, ...hit('light', 1, { level: 'high' })],
  ],
  'solid blow': [
    [0, ...swing('sable', 'B')],
    [133, ...hit('solid')],
  ],
  'heavy kick': [
    [0, ...swing('sable', 'C')],
    [233, ...hit('heavy', 1, { level: 'high' })],
  ],
  'crushing blow': [
    [0, ...swing('mako', 'C')],
    [333, ...hit('crush')],
  ],
  counter: [
    [0, ...swing('mako', 'B')],
    [200, ...hit('heavy', 1, { counter: true })],
    [200, 'slow', { why: 'counter' }],
  ],
  blocked: [
    [0, ...swing('sable', 'B')],
    [133, 'block', { x: 0.5, y: 1.2, side: 1, by: 0, kind: 'solid', dir: 1 }],
  ],
  'heavy blocked': [
    [0, ...swing('mako', 'C')],
    [333, 'block', { x: 0.5, y: 1.2, side: 1, by: 0, kind: 'heavy', dir: 1 }],
  ],
  parry: [
    [0, ...swing('mako', 'B')],
    [200, 'parry', { x: 0.4, y: 1.3, side: 1 }],
  ],
  'chain lash': [
    [0, 'swing', { who: 'mako', side: 0, move: 'S', x: -0.8, special: true }],
    [280, ...hit('lash')],
    [380, ...hit('lash')],
    [480, ...hit('lash')],
    [580, ...hit('lash')],
  ],
  'throwing knife': [
    [0, 'swing', { who: 'sable', side: 0, move: 'S', x: -1.4, special: true }],
    [233, 'shot', { x: -1, y: 1.2, side: 0, look: 'knife' }],
    [520, ...hit('solid', 1, { move: 'shot' })],
  ],
  'floor wave': [
    [0, 'swing', { who: 'mako', side: 0, move: 'dS', x: -1.4, special: true }],
    [316, 'slam', { x: -1, y: 0, power: 1, side: 0 }],
    [333, 'shot', { x: -0.6, y: 0.1, side: 0, look: 'wave' }],
  ],
  'jump and land': [
    [0, 'jump', { side: 0, x: -1 }],
    [740, 'land', { side: 0, x: -0.6 }],
  ],
  dash: [[0, 'dash', { side: 0, x: -1.5, dir: 1 }]],
  'into the wall': [
    [0, 'wall', { x: 4.5, y: 1.2, side: 1, dir: 1 }],
    [900, 'land', { x: 4, side: 1, heavy: true, fall: true }],
  ],
  'into the floor': [
    [0, 'slam', { x: 0.5, y: 0, power: 1, side: 1 }],
    [500, 'land', { x: 0.9, side: 1, heavy: true, fall: true }],
  ],
  'round one': [
    [0, 'round', { n: 1, final: false }],
    [1900, 'fight', {}],
  ],
  'final round': [
    [0, 'round', { n: 3, final: true }],
    [1900, 'fight', {}],
  ],
  'super, Last Light': real(0, 'T', 1.2),
  'super, Steel Mill': real(1, 'T', 1.2),
  'throw, Sable': real(0, 'G', 0.85),
  'throw, Mako': real(1, 'G', 1),
  time: [[0, 'timeup', { by: 0, match: false }]],
  'time, a draw': [[0, 'timeup', { by: -1, match: false }]],
  'last rites': [[0, 'finish', { side: 1, by: 0 }]],
  'thousand cuts': last('cuts', 'sable', 'THOUSAND CUTS', [
    [1.2, 'freeze'],
    [2.2, 'heart'],
    [2.7, 'drops'],
    [3.1, 'stomp'],
    [3.4, 'drops'],
    [3.9, 'stomp'],
    [4.2, 'line'],
    [4.5, 'drops'],
    [4.7, 'line'],
    [5.0, 'stomp'],
    [5.1, 'line'],
    [5.35, 'line'],
    [5.55, 'line'],
    [5.7, 'line'],
    [6.6, 'sheathe'],
    [7.7, 'release'],
    [7.75, 'open'],
    [8.4, 'gore'],
    [8.9, 'gore'],
  ]),
  'into the gears': last('gears', 'sable', 'INTO THE GEARS', [
    [0.9, 'gears'],
    [1.6, 'swell', { time: 1 }],
    [2.6, 'boom'],
    [2.65, 'whip'],
    [3.5, 'jam'],
    [3.9, 'sparks'],
    [4.5, 'sparks'],
    [4.9, 'snap'],
    [5.7, 'silence', { time: 0.7 }],
    [6.4, 'grind'],
    [7.1, 'gore'],
    [8.0, 'gore'],
  ]),
  furnace: last('furnace', 'mako', 'FURNACE', [
    [1.0, 'hook'],
    [2.0, 'drag'],
    [4.6, 'door'],
    [5.2, 'blaze'],
    [6.3, 'fists'],
    [6.8, 'fists'],
    [7.2, 'fists'],
    [7.9, 'fists'],
    [9.2, 'crane'],
    [12.0, 'stomp'],
    [12.8, 'bell'],
    [14.6, 'burst'],
  ]),
  bonebreaker: last('breaker', 'mako', 'BONEBREAKER', [
    [0.9, 'swell', { time: 1.3 }],
    [2.2, 'snap'],
    [2.6, 'heart'],
    [3.6, 'whip'],
    [3.8, 'snap'],
    [5.0, 'whip'],
    [5.2, 'snap'],
    [6.2, 'rise'],
    [8.6, 'silence', { time: 0.6 }],
    [9.1, 'latch'],
    [9.5, 'press'],
    [10.6, 'gore'],
  ]),
  'recorded thousand cuts': taken('cuts', 0, 8.68, [
    [0.02, 'drops'],
    [0.58, 'freeze'],
    [0.98, 'line'],
    [1.38, 'line'],
    [1.73, 'line'],
    [2.03, 'line'],
    [2.28, 'line'],
    [2.5, 'line'],
    [3.67, 'sheathe'],
    [4.1, 'open'],
    [4.1, 'gore'],
  ]),
  'recorded into the gears': taken('gears', 0, 9.03, [
    [1.35, 'whip'],
    [3.23, 'gears'],
    [3.23, 'jam'],
    [5.63, 'grind'],
    [6.47, 'gore'],
  ]),
  'recorded furnace': taken('furnace', 1, 10.17, [
    [0.92, 'hook'],
    [2.22, 'blaze'],
    [4.53, 'silence'],
    [5.85, 'bell'],
    [7.62, 'burst'],
  ]),
  'recorded bonebreaker': taken('breaker', 1, 11.88, [
    [1.35, 'snap'],
    [4.22, 'snap'],
    [7.02, 'whip'],
    [7.95, 'press'],
    [8.77, 'stomp'],
    [8.77, 'latch'],
    [9.75, 'boom'],
    [9.75, 'gore'],
  ]),
  'recorded Last Light': takenSuper(
    'lastlight',
    0,
    300,
    5.55,
    [
      [0.3, 20, 'solid', 0.05],
      [0.7, 44, 'solid', 0.06],
      [0.97, 58, 'solid', 0.08],
      [1.62, 92, 'heavy', 0.12],
      [2.52, 132, 'heavy', 0.14],
      [4.22, 230, 'crush', 0.34],
    ],
    [
      [0.03, 'lastlight.in'],
      [3.12, 'lastlight.quiet'],
      [4.22, 'lastlight.cut'],
    ],
  ),
  'recorded Steel Mill': takenSuper(
    'steelmill',
    1,
    300,
    5.53,
    [
      [0.22, 14, 'solid', 0.06],
      [0.78, 44, 'solid', 0.1],
      [1.6, 84, 'heavy', 0.14],
      [2.52, 126, 'heavy', 0.14],
      [3.68, 190, 'crush', 0.36],
    ],
    [
      [0.03, 'steelmill.chain'],
      [1.6, 'steelmill.upper'],
      [3.68, 'steelmill.slam'],
    ],
  ),
  'extra time': [[0, 'extra', {}]],
  'both down': [
    [0, 'slow', { why: 'ko' }],
    [0, 'ko', { side: -1, by: -1, fallen: [0, 1], x: 0, y: 1, match: false, double: true }],
  ],
  'perfect win': [[0, 'win', { side: 0, who: 'sable', perfect: true }]],
  win: [[0, 'win', { side: 0, who: 'mako', perfect: false }]],
  'knock-out': [
    [0, ...swing('mako', 'C')],
    [333, ...hit('crush', 1, { dead: true })],
    [333, 'slow', { why: 'ko' }],
    [333, 'ko', { side: 1, by: 0, x: 0.5, y: 1, match: false }],
    [1700, 'land', { x: 1.6, side: 1, heavy: true, fall: true }],
  ],
}
const first = row('Moments')
Object.entries(moments).forEach(([n, list], i) => button(first, n, send(list), keys[i], true))
const words = row("Cues of a scene: events.send('cue', { name, x })")
for (const n of NAMES) button(words, n, () => events.send('cue', { name: n, x: 0.6 }))
const vol = row('Volumes')
for (const k of ['master', 'hits', 'voices', 'crowd', 'place', 'music']) {
  const d = document.createElement('div')
  d.className = 'bar'
  d.innerHTML = `<span>${k}</span><b style="--v:100%"></b>`
  d.lastChild.onpointerdown = (e) => {
    const v = Math.max(0, Math.min(1, e.offsetX / 92))
    d.lastChild.style.setProperty('--v', v * 100 + '%')
    audio.volume(k, v)
  }
  vol.append(d)
}
const files = row('Write a file')
button(files, 'demo match, 60 s', async () => save(await renderMatch(1, { seconds: 60 }), 'match.wav'))
const save = (raw, name) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([raw], { type: 'audio/wav' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  note.textContent = name + ' is written'
}
window.ready = load().then((bank) => {
  const names = Object.keys(bank.sounds),
    kinds = [
      ['Blows', /^(blow|skin|cloth|leather|steel|block|parry|tech)/],
      ['Air', /^(whoosh|blade_air|chain_air|throw)/],
      ['Bodies', /^(step|splash|grate|scuff|move|jump|land|fall|slam|wall|quake|chain$|blade_stop|debris)/],
      ['Foundry', /^(furnace|rain|works|hammer|clang|hoist|steam|groan|pour|thunder)$/],
      ['Menus', /^ui_/],
      ['Voices', /^(call|mako|sable)_/],
      ['The rest', /./],
    ],
    used = new Set()
  let k = 0
  for (const [title, rule] of kinds) {
    const list = names.filter((n) => !used.has(n) && rule.test(n))
    if (!list.length) continue
    const to = row(title)
    for (const n of list) {
      used.add(n)
      let h = null
      button(
        to,
        `${n} ${bank.sounds[n].length > 1 ? bank.sounds[n].length : ''}`,
        () => {
          const M = audio.mixer
          if (!M) return
          const loop = bank.sounds[n][0].loop
          if (h && loop) {
            M.stop(h, M.now, 0.2)
            h = null
          } else h = M.play(n, { group: 'ui', loop })
        },
        keys[k++],
      )
    }
  }
  note.textContent = `${names.length} names, ${names.reduce((a, n) => a + bank.sounds[n].length, 0)} sounds`
  return true
})
Object.assign(window, { audio, events, renderMatch, renderTape, renderSound, toWav, moments })
