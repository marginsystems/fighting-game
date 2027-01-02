import type { Foundry, WordSpec } from './forge.ts'
import type { Item, Items, Menu } from './controls.ts'
import type { Action as Button } from '../game/keys.ts'
import type { Setting, Settings } from '../game/settings.ts'
import type { Act, Labels, Pause, Result, School, Training, UIConfig } from './contracts.ts'
import type { Nav, Source } from './nav.ts'
import type { Sheet, ScreenData } from './sheet.ts'
import { casting, unseen } from './casting.ts'
import { createSheet } from './sheet.ts'
import { createPanels, thirdDrill } from './panels.ts'
import { move, wheels, later, SNAP, SOFT } from './spring.ts'
import { el, element } from './dom.ts'
import { list, turning, words } from './controls.ts'
import { arrow, cap, icon, keyed, keyName, FLAME, SPEAKER, WAVES, CROSS } from './glyphs.ts'
import { NAME, WHO as ALL } from './facts.ts'
import { fonts } from './fonts.ts'
import { LESSONS, isLesson } from '../game/lessons.ts'
import { LOGO } from './logo.ts'
import { createMaker } from './maker.ts'
import { DEFAULT_KEYS, keyToShow } from '../game/keys.ts'
import { moveScreen, scrollbar } from './moves.ts'
import { createArenaTabs } from './arenas.ts'
import { ARENAS } from '../stage/choice.ts'

export const defaults = (): Omit<UIConfig, 'online'> => ({
  sound: false,
  master: 0.9,
  music: 0.7,
  effects: 0.9,
  voices: 0.9,
  blood: true,
  camera: 1,
  quality: 'auto',
  size: 1,
  rate: false,
  ran: null,
  light: false,
  slow: false,
  lasts: false,
  rumble: true,
  hints: true,
  dummy: 'stand',
  drill: 'all',
  refill: true,
  meter: false,
  boxes: false,
  numbers: true,
  keys: DEFAULT_KEYS.map((k) => ({ ...k })),
  pad: { A: 'X', B: 'Y', C: 'B', S: 'A', T: 'RT', G: 'LB' },
  touch: { A: 'L', B: 'M', C: 'H', S: 'S', T: FLAME },
})
const BUTTON: Record<Button, string> = {
  U: 'Jump',
  D: 'Crouch',
  L: 'Left',
  R: 'Right',
  A: 'Light',
  B: 'Medium',
  C: 'Heavy',
  S: 'Special',
  T: 'Fire',
  G: 'Throw',
}

const keyOrder = Object.keys(BUTTON).filter((key): key is Button => Object.hasOwn(BUTTON, key))

interface ScreenOptions {
  root: HTMLElement
  foundry: Foundry | null
  nav: Nav
  act: Act
  config: UIConfig
  changed: (name: string | null) => void
  roster?: string[]
}

type MenuName = 'title' | 'pause' | 'settings' | 'options' | 'moves' | 'result' | 'school'

function menuOf(s: Sheet): Menu {
  if (!s.list) throw new Error('Missing menu on ' + s.name)
  return s.list
}

interface Speaker {
  box: HTMLElement
  readonly on: boolean
  flip(): void
  set(enabled: boolean): void
  show(visible: boolean): void
}

export interface Screens extends ReturnType<typeof createPanels> {
  layer: HTMLElement
  front: HTMLElement
  sheet(name: string, options?: Parameters<typeof createSheet>[2]): Sheet
  open(screen: Sheet, keep?: boolean): void
  back(from: string): void
  close(): Promise<void>
  arenas: ReturnType<typeof createArenaTabs>
  speaker: Speaker
  exit: { show(name: string | null): void }
  labels(player?: number, device?: Source): Labels
  signs(steps: string[], labels: Labels, face?: number): HTMLElement[]
  screens: Record<MenuName, () => Sheet>
  readonly now: Sheet | null
  size(): void
  show(name: MenuName, data?: ScreenData, keep?: boolean): void
  words(more?: Sheet[]): (() => WordSpec[])[]
  rehearse(picture: () => Promise<void>, more?: Sheet[]): Promise<void>
  refresh(): void
}

export function createScreens({ root, foundry, nav, act, config, changed, roster: WHO = ALL }: ScreenOptions): Screens {
  const layer = el('div.screens'),
    front = el('div.screens.front')
  root.append(layer)
  let now: Sheet | null = null
  const before: Sheet[] = [],
    all: Partial<Record<MenuName, Sheet>> = {}
  const labels = (player = 0, device = nav.device): Labels =>
    device === 'pad'
      ? config.pad
      : device === 'touch'
        ? config.touch
        : Object.fromEntries(
            (['A', 'B', 'C', 'S', 'T', 'G'] as const).map((k) => [
              k,
              keyName(keyToShow(config.keys[player === 1 ? 1 : 0][k])),
            ]),
          )
  const signs = (steps: string[], L: Labels, face = 1) =>
    steps
      .flatMap((k: string) =>
        k === 'G' && !L.G
          ? ['A', '+', 'B']
          : [k === 'fwd' || k === 'back' ? ((k === 'fwd') === face > 0 ? 'right' : 'left') : k],
      )
      .map((k: string) => (k === '+' || k === 'hold' ? el('span.plus', k) : cap(k, L)))

  const sheet = (name: string, options?: Parameters<typeof createSheet>[2]) => createSheet(layer, name, options)
  const seen = (s: Sheet) => {
    s.box.style.opacity = ''
    s.box.inert = false
  }
  const open = (s: Sheet, keep: boolean | undefined = false) => {
    const old = now
    if (keep && old) before.push(old)
    else before.length = 0
    now = s
    old?.leave()
    seen(s)
    s.enter(old ? 0.1 : 0)
    nav.set(s)
    panel.look()
    changed(s.name)
  }
  const back = (from: string) => {
    const s = before.pop()
    if (!s) {
      act('back', { from })
      return
    }
    now?.leave()
    now = s
    seen(s)
    s.enter(0.1)
    nav.set(s)
    changed(s.name)
    act('back', { from })
  }
  const close = () => {
    before.length = 0
    if (!now) return Promise.resolve()
    const old = now
    const p = new Promise<void>((done) => old.leave(done))
    now = null
    nav.set(null)
    panel.look()
    changed(null)
    return p
  }

  const arenas = createArenaTabs({ arenas: ARENAS, pick: (id) => act('arena', { id }) })
  const title = () => {
    const s = sheet('title', { label: 'Last Rites' }),
      logo = el('h1.logo', { 'aria-label': 'Last Rites' }),
      menu = el('div.menu'),
      maker = createMaker()
    s.box.append(el('div.lock', logo, menu), arenas.box, maker)
    s.put(maker, { wait: 0.34 })
    s.put(arenas.box, { x: 0, y: -14, wait: 0.34 })
    let best: number | null = null
    const cast = casting(
      foundry,
      logo,
      LOGO.text,
      { ...LOGO, dark: 0.7 },
      { fade: 0, scale: 1.16, heat: 1.5, keep: 1.1 },
      (w) => {
        const v = w.v,
          foot = (): Parameters<typeof w.spark>[3] => {
            if (!foundry || !w.word.foot) return {}
            const [x, half, , low] = w.word.foot.map((n) => n / foundry.forge.ratio)
            return { x, y: low + half * 5, box: [w.word.foot[1], w.word.foot[1] * 4] }
          }
        v.to({ fade: 1 }, { f: 5, z: 1 })
        v.to({ scale: 1 }, { f: 2.6, z: 0.9 })
        v.to({ heat: 0 }, { f: 0.42, z: 1 }, 0.18)
        v.to({ sweep: 1.8 }, { f: 0.42, z: 1 }, 1)
        v.to({ keep: 0.86 }, { f: 0.3, z: 1 }, 0.4)
        later(0.12, () => w.spark(110, 1))
        let next = 2.4,
          sweep = 6
        w.each = (_, dt: number) => {
          if (w.done) return
          if (w.t > 3) v.set({ keep: 0.86 + 0.05 * Math.sin(w.t * 1.3) + 0.03 * Math.sin(w.t * 5.1) })
          if ((next -= dt) < 0) {
            next = 1.4 + ((w.t * 7919) % 1) * 2.8
            w.spark(9 + (((w.t * 997) % 9) | 0), 0.26, 0, foot())
          }
          if ((sweep -= dt) < 0) {
            sweep = 8
            v.set({ sweep: -1.9 })
            v.to({ sweep: 1.9 }, { f: 0.34, z: 1 })
          }
        }
      },
    )
    const items = [
      { text: 'Fight', name: 'ladder', go: () => act('play', { mode: 'ladder' }) },
      { text: 'Fight school', note: 'Tutorial', go: () => act('school') },
      config.online && { text: 'Open world', note: 'Online', go: () => act('play', { mode: 'online' }) },
      { text: 'Two players', go: () => act('play', { mode: 'versus' }) },
      { text: 'Training', go: () => act('play', { mode: 'training' }) },
      {
        text: 'Moves',
        go: () => {
          open(screens.moves(), true)
          act('moves')
        },
      },
      {
        text: 'Settings',
        go: () => {
          open(screens.settings(), true)
          act('settings')
        },
      },
    ]
    s.list = list({ label: 'Menu', role: 'menu', nav, items })
    menu.append(s.list.box)
    s.wait = 0.34
    const note = el('span.note'),
      nm = move(note, { o: 0 })
    s.list.rows[0].box.append(note)
    s.came = () => {
      maker.inert = false
      arenas.size()
      fonts()
        .then(() => {
          if (now === s) {
            arenas.size()
            cast.show()
          }
        })
        .catch((error: unknown) => console.warn('Title', error))
    }
    s.went = () => {
      maker.inert = true
      cast.hide()
    }
    s.fit = () => {
      cast.size()
      arenas.size()
    }
    s.words = () => [cast.spec()]
    s.on = (cmd, info) => cmd === 'back' || menuOf(s).on(cmd, info)
    s.fill = (d: Partial<Result> = {}) => {
      if (d.best !== undefined && d.best !== best) {
        best = d.best
        note.textContent = best ? `Best run ${best}` : ''
        nm.to({ o: best ? 1 : 0 })
      }
    }
    return s
  }

  const lighter = (note: string) => config.slow && { text: 'Light picture', note, go: () => act('light') }

  const pause = () => {
    const s = sheet('pause', { label: 'Paused' }),
      h = el('h2.big', 'Paused'),
      body = el('div.body')
    s.box.append(el('div.col', h, body))
    s.put(h)
    const key = turning('note'),
      hold = (device: string) => {
        const by = device === 'pad' ? 'Start' : device === 'touch' ? '' : 'Esc'
        key.set(by, () => by)
      }
    nav.watch(hold)
    s.fill = (d: Pause = {}) => {
      if (d.device) nav.use(d.device)
      hold(nav.device)
      s.who = d.who
      const items = [
          { text: 'Resume', go: () => act('resume') },
          d.searching && {
            text: 'Cancel search',
            go: () => {
              act('find')
              act('resume')
            },
          },
          !(d.online && root.dataset.shape === 'mini') && lighter('The fight starts again'),
          {
            text: 'Moves',
            go: () => {
              screens.moves().fill({ who: s.who })
              open(screens.moves(), true)
              act('moves')
            },
          },
          d.training && { text: 'Fight school', go: () => act('school') },
          d.training && {
            text: 'Training',
            go: () => {
              const t = screens.options()
              t.fill()
              open(t, true)
            },
          },
          {
            text: 'Settings',
            go: () => {
              open(screens.settings(), true)
              act('settings')
            },
          },
          d.online && { text: 'Invite a friend', go: () => act('friend') },
          !d.online && { text: 'Restart', go: () => act('restart') },
          { text: d.online ? 'Change fighter' : 'Choose fighters', go: () => act('select') },
          { text: d.online ? 'Leave' : 'Leave the fight', go: () => act('title') },
        ],
        kind = `${!!d.training} ${!!d.online} ${config.slow} ${!!d.searching}`
      if (s.list && s.for === kind) return
      s.for = kind
      s.list = list({ label: 'Paused', role: 'menu', nav, items, onBack: () => act('resume') })
      s.list.rows[0].box.append(key.box)
      body.replaceChildren(s.list.box)
      if (now === s) s.list.enter()
    }
    s.fill()
    return s
  }

  const tell =
    <K extends Setting>(name: K) =>
    (value: Settings[K]) => {
      const current: Settings = config
      current[name] = value
      if (name === 'sound') speaker.set(config.sound)
      act('set', { name, value })
    }
  const paged = (name: string, label: string, items: Items) => {
    const s = sheet(name, { label }),
      h = el('h2.big', label),
      roll = el('div.scroll'),
      bar = scrollbar(roll)
    s.box.append(el('div.col', h, el('div.rolls', roll, bar.box)))
    s.put(h)
    s.list = list({ label, nav, items, onBack: () => back(name), moved: () => bar.look() })
    roll.append(s.list.box)
    s.came = () => bar.look()
    s.fit = () => bar.look()
    return s
  }
  const coarse = () => matchMedia('(pointer: coarse)').matches,
    glass = () => !nav.typed && coarse() && !matchMedia('(any-pointer: fine)').matches
  const pads = () => {
    try {
      return [...navigator.getGamepads()].some(Boolean)
    } catch {
      return false
    }
  }
  const settings = () => {
    const c = config,
      key = (k: Button): Item => ({
        kind: 'keys',
        text: BUTTON[k],
        name: 'key.' + k,
        values: c.keys.map((q) => keyToShow(q[k])),
        change: (player, code) => {
          c.keys[player][k] = [code]
          act('bind', { player, button: k, code })
        },
      })
    const s = paged('settings', 'Settings', [
      { kind: 'switch', text: 'Sound', name: 'sound', value: c.sound, change: tell('sound') },
      ...(
        [
          ['master', 'Volume'],
          ['music', 'Music'],
          ['effects', 'Effects'],
          ['voices', 'Voices'],
        ] as const
      ).map(([n, text]): Item => ({ kind: 'slide', text, name: n, value: c[n], change: tell(n) })),
      { kind: 'head', text: 'Picture' },
      {
        kind: 'pick',
        text: 'Picture size',
        name: 'quality',
        value: c.quality,
        options: [
          ['auto', 'Auto'],
          ['full', 'Full'],
          ...(coarse() ? [] : [['light', 'Light'] satisfies [string, string]]),
        ],
        change: (v: string) => {
          if (v !== 'light' && v !== 'auto' && v !== 'full') return
          tell('quality')(v)
          picture()
        },
      },
      { text: 'Reload now', name: 'renew', role: 'button', fold: true, note: ' ', go: () => act('renew') },
      { kind: 'switch', text: 'Frame rate', name: 'rate', value: c.rate, change: tell('rate') },
      { kind: 'slide', text: 'Camera shake', name: 'camera', value: c.camera, change: tell('camera') },
      { kind: 'switch', text: 'Blood', name: 'blood', value: c.blood, change: tell('blood') },
      { kind: 'head', text: 'Play' },
      { kind: 'switch', text: 'Hints', name: 'hints', value: c.hints, change: tell('hints') },
      ...(glass() && !pads()
        ? []
        : [
            {
              kind: 'switch' as const,
              text: 'Gamepad rumble',
              name: 'rumble',
              value: c.rumble,
              change: tell('rumble'),
            },
          ]),
      ...(glass()
        ? []
        : [{ kind: 'head' as const, text: 'Keys', cells: ['Player 1', 'Player 2'] }, ...keyOrder.map(key)]),
    ])
    const picture = () => {
      const other = !coarse() && (config.quality === 'light') !== !!config.light,
        row = (name: string) => {
          const item = menuOf(s).rows.find((r) => r.name === name)
          if (!item) throw new Error('Missing setting ' + name)
          return item
        }
      row('quality').say?.(other ? 'After a reload' : config.size < 0.995 ? `${Math.round(config.size * 100)} %` : '')
      menuOf(s).unfold('renew', other && config.lasts)
      element(row('renew').box.querySelector('.note')).textContent = before.some((b) => b.name === 'pause')
        ? 'The fight starts again'
        : ''
      row('rate').say?.(config.ran ? `${config.ran.mean} fps, lowest ${config.ran.low}` : '')
    }
    s.glass = glass()
    s.fill = () => {
      for (const n of [
        'sound',
        'master',
        'music',
        'effects',
        'voices',
        'quality',
        'rate',
        'camera',
        'blood',
        'hints',
        'rumble',
      ] as const)
        menuOf(s).value(n, config[n])
      picture()
      for (const b of keyOrder)
        menuOf(s).value(
          'key.' + b,
          config.keys.map((k) => keyToShow(k[b])),
        )
    }
    return s
  }
  const options = () => {
    const route = el('span')
    const s = paged('options', 'Training', [
      {
        kind: 'pick',
        text: 'Dummy',
        name: 'dummy',
        value: config.dummy,
        options: [
          ['stand', 'Stand'],
          ['crouch', 'Crouch'],
          ['jump', 'Jump'],
          ['block', 'Block'],
          ['after', 'After a hit'],
          ['fight', 'Fight'],
        ],
        change: train('dummy'),
      },
      {
        kind: 'pick',
        text: 'Combo drill',
        name: 'drill',
        value: config.drill,
        options: [
          ['all', 'In turn'],
          ['sweep', 'Sweep'],
          ['ground', 'Chain'],
          ['air', route],
          ['off', 'Off'],
        ],
        change: train('drill'),
      },
      { kind: 'switch', text: 'Refill health', name: 'refill', value: config.refill, change: train('refill') },
      { kind: 'switch', text: 'Full meter', name: 'meter', value: config.meter, change: train('meter') },
      { kind: 'switch', text: 'Hit boxes', name: 'boxes', value: config.boxes, change: train('boxes') },
      { kind: 'switch', text: 'Numbers', name: 'numbers', value: config.numbers, change: train('numbers') },
      {
        text: 'Moves',
        role: 'button',
        go: () => {
          screens.moves().fill({ who: all.pause?.who })
          open(screens.moves(), true)
          act('moves')
        },
      },
    ])
    s.fill = () => {
      route.textContent = thirdDrill(all.pause?.who)
      for (const n of ['dummy', 'drill', 'refill', 'meter', 'boxes', 'numbers'] as const) menuOf(s).value(n, config[n])
    }
    return s
  }
  const train =
    <K extends keyof Training>(name: K) =>
    (value: Training[K]) => {
      const current: Training = config
      current[name] = value
      panel.look()
      act('train', { name, value })
    }

  const moves = () =>
    moveScreen(sheet('moves', { label: 'Moves', scrim: 'wide' }), {
      nav,
      roster: WHO,
      back,
      active: (s) => now === s,
      labels,
      signs,
    })

  const school = () => {
    const s = sheet('school', { label: 'Fight school' })
    const h = el('h2.big', 'Fight school'),
      progress = el('div.mastery'),
      why = el('p.reason', { role: 'status' }),
      body = el('div.body')
    s.box.append(el('div.col', h, progress, body, why))
    s.put(h)
    s.put(progress)
    s.put(why)
    s.fill = ({ cleared = [], applied = [], resume, passed, ladder, who }: School = {}) => {
      const back = () => act(resume ? 'resumeDrill' : ladder ? 'continueFight' : 'title')
      const items = [
        resume && { text: 'Resume lesson', go: back, why: 'Return to this attempt.' },
        ...Object.entries(LESSONS).map(([id, skill]) => ({
          text: skill.name,
          why: skill.why,
          note: applied.includes(id) ? 'Used in a fight' : cleared.includes(id) ? 'Passed' : '',
          go: () => act('lesson', { id }),
        })),
        passed &&
          !ladder && {
            text: 'Try it in a fight',
            go: () => act('applyLesson'),
            why: 'Start a solo fight with ' + NAME(who) + '. Use the skill once to earn a mark here.',
          },
        ladder
          ? { text: 'Continue run', go: () => act('continueFight'), why: 'Return to the ladder at the same rung.' }
          : {
              text: 'Free training',
              go: () => act('freePractice'),
              why: 'Practise combos or set up a training partner.',
            },
        !ladder && { text: 'Change fighter', go: () => act('changeStudent'), why: 'Pick someone else for practice.' },
        {
          text: 'Main menu',
          go: () => act('title'),
          why: ladder ? 'Leave the run. Your lessons stay marked.' : 'Return to the title.',
        },
      ].filter((item) => !!item)
      progress.textContent =
        passed && isLesson(passed.id)
          ? LESSONS[passed.id].name + ' passed · 3 correct in ' + passed.attempts + ' tries'
          : (who ? NAME(who) + ' · ' : '') + cleared.length + ' of 4 passed · Get three right to pass'
      const next = Object.keys(LESSONS).findIndex((id) => !cleared.includes(id))
      const focus = resume ? 0 : passed ? Object.keys(LESSONS).length : next < 0 ? 0 : next
      s.list = list({ label: 'Lessons', role: 'menu', nav, items, onBack: back, focus })
      why.textContent = items[focus].why
      s.list.rows.forEach((row, i) =>
        row.box.addEventListener('focusin', () => {
          why.textContent = items[i].why
        }),
      )
      body.replaceChildren(s.list.box)
      if (now === s) s.list.enter()
    }
    return s
  }

  const result = () => {
    const s = sheet('result', { label: 'Result', scrim: 'slim' }),
      name = el('h2.cast'),
      sub = words('lead', ''),
      table = el('div.table', { role: 'table' }),
      tip = el('div.tip_'),
      body = el('div.body')
    s.box.append(el('div.col', name, sub.box, tip, table, body))
    s.put(sub.box, { wait: 0.25 })
    s.put(tip, { wait: 0.3 })
    let cast: ReturnType<typeof casting> | null = null,
      headline = '',
      rows: { wheel: ReturnType<typeof wheels>; goal: number }[] = []
    const next = (d: Partial<Result> = {}) => {
      const kind = `${!!d.online} ${!!d.alone} ${config.slow} ${d.public} ${d.lesson} ${d.ladder}`
      if (s.list && s.for === kind) return
      s.for = kind
      s.list = list({
        label: 'Next',
        role: 'menu',
        nav,
        items: [
          !d.alone && { text: 'Rematch', note: ' ', go: () => act('rematch') },
          d.public && { text: 'Find opponent', name: 'find', note: 'Online', go: () => act('find') },
          d.lesson !== undefined && {
            text: d.lesson && isLesson(d.lesson) ? 'Practise ' + LESSONS[d.lesson].name.toLowerCase() : 'Fight school',
            go: () => act('school'),
          },
          !d.online && lighter('Runs smoother'),
          d.ladder && { text: 'Back to the ladder', note: d.ladder, go: () => act('continueFight') },
          d.online && { text: 'Open world', go: () => act('world') },
          { text: 'Choose fighters', go: () => act('select') },
          { text: 'Leave', go: () => act('title') },
        ],
        onBack: () => act('title'),
      })
      body.replaceChildren(s.list.box)
      if (now === s) s.list.enter()
    }
    s.opponent = (state: string) => {
      const row = menuOf(s).rows.find((r) => r.name === 'find')
      if (!row) return
      const busy = state === 'search',
        ready = state === 'ready'
      element(row.box.querySelector('.label')).textContent = busy
        ? 'Cancel search'
        : ready
          ? 'Opponent waiting'
          : 'Find opponent'
      const note = element(row.box.querySelector('.note'))
      note.textContent = busy ? 'Searching…' : ready ? 'Join' : 'Online'
      row.box.classList.toggle('waiting', ready)
      menuOf(s).size()
    }
    next()
    s.wait = 0.5
    s.fill = (d: Partial<Result> = {}) => {
      s.box.classList.toggle('solo', d.lesson !== undefined)
      next(d)
      const right = d.at != null && d.at < 0.42
      s.box.classList.toggle('right', right)
      menuOf(s).side = right ? -1 : 1
      for (const p of s.parts) p.x = Math.abs(p.x) * (right ? 1 : -1)
      const who = d.who || d.winner,
        text = d.title || (who ? `${NAME(who)} wins` : 'Draw')
      name.setAttribute('aria-label', text)
      rows = []
      if (headline !== text.toUpperCase()) {
        cast?.hide({ f: 9 })
        cast = null
        headline = text.toUpperCase()
      }
      sub.set(
        d.line ||
          (d.streak && d.streak > 1
            ? `${d.streak} in a row` + ((d.best ?? 0) > d.streak ? `, best ${d.best}` : '')
            : d.streak
              ? (d.best ?? 0) > 1
                ? `Best run ${d.best}`
                : 'First win'
              : d.rounds
                ? `Rounds ${d.rounds.join(' to ')}`
                : ''),
      )
      const best = d.winnerSide ?? (d.names || WHO.map(NAME)).indexOf(NAME(who)),
        won = (i: number) => (best < 0 || best === i ? '.won' : '')
      table.classList.toggle('long', d.names?.some((n) => n.length > 6) ?? false)
      const names = d.names || WHO.map(NAME),
        list_ = d.rows || []
      table.replaceChildren(
        ...(list_.length
          ? [
              el(
                'div.tr.th',
                { role: 'row' },
                el('span', { role: 'columnheader' }, ''),
                el('span.n' + won(0), { role: 'columnheader' }, names[0]),
                el('span.n' + won(1), { role: 'columnheader' }, names[1]),
              ),
            ]
          : []),
        ...list_.map(([label, a, b]) => {
          const cell = (v: string | number, i: number) => {
            const e = el('span.n' + won(i), { role: 'cell', 'aria-label': String(v) })
            if (typeof v === 'number') {
              const w = wheels(e, 5, { how: { f: 1.7, z: 1 }, align: 'right' })
              w.set(0, true)
              rows.push({ wheel: w, goal: v })
            } else e.textContent = v
            return e
          }
          return el('div.tr', { role: 'row' }, el('span', { role: 'rowheader' }, label), cell(a, 0), cell(b, 1))
        }),
      )
      s.box.classList.toggle('told', !!d.tip)
      tip.replaceChildren(...(d.tip ? [el('p.do', keyed(d.tip.text)), el('p.why', d.tip.why)] : []))
      s.parts = s.parts.slice(0, 2)
      ;[...table.children].forEach((e, i) =>
        s.put(element(e), { x: right ? 26 : -26, wait: (d.tip ? 0.37 : 0.32) + i * 0.03 }),
      )
      if (d.next) {
        const [row] = menuOf(s).rows
        element(row.box.querySelector('.label')).textContent = d.next
        element(row.box.querySelector('.note')).textContent = d.note || ''
      }
      if (now === s) {
        for (const p of s.parts.slice(2)) s.come(p, -0.32)
        s.came?.()
      }
    }
    const room = () => {
      const h = sub.now.offsetHeight
      if (h) sub.box.style.height = h + 'px'
    }
    s.say = (text: string) => {
      if (now !== s) return
      sub.set(text)
      room()
    }
    const lines = (text: string) => text.split(/ (?=WINS$)/)
    s.came = () => {
      fonts()
        .then(() => {
          if (now !== s) return
          room()
          cast ||= casting(
            foundry,
            name,
            lines(headline),
            { px: 'high', align: 'left' },
            { heat: 1.4, pour: 0 },
            (w) => {
              w.v.to({ pour: 1 }, { f: 1.2, z: 1 })
              w.v.to({ heat: 0 }, { f: 0.7, z: 1 }, 0.35)
              w.v.to({ sweep: 1.8 }, { f: 0.5, z: 1 }, 0.7)
              later(0.1, () => w.spark(50, 0.7))
            },
          )
          cast.show()
          for (const { wheel, goal } of rows) {
            wheel.size()
            wheel.set(goal)
          }
        })
        .catch((error: unknown) => console.warn('Result', error))
    }
    s.words = () =>
      [...WHO.map((w) => `${NAME(w)} wins`), 'Draw'].map((t) =>
        casting(foundry, name, lines(t.toUpperCase()), { px: 'high' }).spec(),
      )
    s.went = () => {
      cast?.hide()
      cast = null
    }
    s.fit = () => {
      room()
      cast?.size()
    }
    return s
  }

  const { finish, panel } = createPanels({ layer, front, act, config, labels, signs, open: () => !!now })
  const speaker = (() => {
    const waves = el('span.wv', icon(WAVES)),
      cross = el('span.wv', icon(CROSS)),
      say = words('say', 'Sound off'),
      box = el(
        'div.speaker',
        { role: 'switch', tabindex: '0', 'aria-checked': 'false', 'aria-label': 'Sound', onclick: () => flip() },
        say.box,
        el('span.ic', icon(SPEAKER), waves, cross),
      ),
      m = move(box, { y: 14, o: 0 }),
      w = move(waves, { o: 0 }),
      x = move(cross, { o: 1 })
    let on = false
    const flip = () => {
        p.set(!on)
        config.sound = on
        all.settings?.list?.value('sound', on)
        act('set', { name: 'sound', value: on })
      },
      p = {
        box,
        flip,
        get on() {
          return on
        },
        set(v: boolean) {
          v = !!v
          if (v === on) return
          on = v
          box.setAttribute('aria-checked', String(v))
          w.to({ o: v ? 1 : 0 })
          x.to({ o: v ? 0 : 1 })
          say.set(v ? 'Sound on' : 'Sound off')
          box.classList.toggle('on', v)
        },
        show(v: boolean) {
          m.to({ y: v ? 0 : 14, o: v ? 1 : 0 }, v ? SOFT : SNAP)
        },
      }
    layer.append(box)
    box.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        flip()
        e.stopPropagation()
        e.preventDefault()
      }
    })
    return p
  })()

  const BACK = ['settings', 'options', 'moves', 'select', 'online']
  const exit = (() => {
    const go = () => p.on && now?.on('back', {}),
      box = el(
        'div.exit',
        { role: 'button', tabindex: '-1', 'aria-label': 'Back', onclick: () => go() },
        arrow('left'),
        el('span', 'Back'),
      ),
      m = move(box, { y: 14, o: 0 })
    const p = {
      box,
      on: false,
      show(name: string | null) {
        p.on = !!name && BACK.includes(name)
        box.inert = !p.on
        box.tabIndex = p.on ? 0 : -1
        m.to({ y: p.on ? 0 : 14, o: p.on ? 1 : 0 }, p.on ? SOFT : SNAP)
      },
    }
    box.inert = true
    layer.append(box)
    box.addEventListener('keydown', (e) => {
      if (!/^(Enter|NumpadEnter|Space)$/.test(e.code)) return
      e.stopPropagation()
      e.preventDefault()
      if (!e.repeat) go()
    })
    return p
  })()

  const screens: Record<MenuName, () => Sheet> = {
    title: () => (all.title ??= title()),
    pause: () => (all.pause ??= pause()),
    settings: () => {
      const s = all.settings
      if (s && s !== now && s.glass !== glass()) {
        s.box.remove()
        delete all.settings
      }
      return (all.settings ??= settings())
    },
    options: () => (all.options ??= options()),
    moves: () => (all.moves ??= moves()),
    result: () => (all.result ??= result()),
    school: () => (all.school ??= school()),
  }
  return {
    layer,
    front,
    sheet,
    open,
    back,
    close,
    arenas,
    speaker,
    exit,
    panel,
    finish,
    labels,
    signs,
    screens,
    get now() {
      return now
    },
    size() {
      now?.size?.()
    },
    show(name: MenuName, data?: ScreenData, keep?: boolean) {
      const s = screens[name]()
      s.fill?.(data || {})
      if (now !== s) open(s, keep)
    },
    words: (more: Sheet[] = []) => [...Object.values(all), ...more].map((s) => () => unseen(s.box, s.words)),
    async rehearse(picture: () => Promise<void>, more: Sheet[] = []) {
      for (const get of [...Object.values(screens), ...more.map((s) => () => s)]) {
        const s = get()
        await picture()
        if (s === now || before.includes(s)) continue
        s.box.style.opacity = '.004'
        s.box.inert = true
        s.fill?.(s.name === 'result' ? { who: WHO[0], streak: 0, rows: [['Damage', 0, 0]] } : {})
        s.enter()
        s.size()
        await picture()
        await picture()
        if (s !== now) s.cut()
        seen(s)
      }
    },
    refresh() {
      for (const n of ['settings', 'options'] as const) all[n]?.fill()
      speaker.set(config.sound)
    },
  }
}
