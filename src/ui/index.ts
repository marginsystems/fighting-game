import type { Device } from '../game/keys.ts'
import type { Profile } from '../game/online.ts'
import type { Spent } from '../game/spent.ts'
import type { Finisher } from '../sim/types.ts'
import type {
  Act,
  ArenaState,
  CallData,
  Coach,
  CornerRow,
  DrillProgress,
  FinisherOptions,
  FloorDisplay,
  Lobby,
  Matchup,
  Pause,
  Result,
  School,
  SearchSign,
  Selection,
  TrainingFrame,
  UIConfig,
  VersusPlayer,
} from './contracts.ts'
import type { Touch } from './touch.ts'
import type { HudControls } from './hud.ts'
import type { Screens } from './screens.ts'
import type { WordSpec } from './forge.ts'
import type { Motion } from './spring.ts'
import type { Room } from '../view/line.ts'
import { cover } from './first.ts'
import './ui.css'
import { move, drive, later, picture, still, wheels, SNAP, SOFT } from './spring.ts'
import { el, clamp } from './dom.ts'
import { fonts } from './fonts.ts'
import { createFoundry } from './forge.ts'
import { createHold } from './hold.ts'
import { createHud } from './hud.ts'
import { createCalls } from './calls.ts'
import { createNav } from './nav.ts'
import { createScreens, defaults } from './screens.ts'
import { turning } from './controls.ts'
import { createOnline } from './online.ts'
import { createFloorSigns } from './floor.ts'
import { createSearchStrip } from './search.ts'
import { createSelect, createVersus } from './select.ts'
import { createCorners } from './corners.ts'
import { createTouch } from './touch.ts'
import { lessons, WHO } from './facts.ts'
import { icon, keyed, SHUT } from './glyphs.ts'

interface UIOptions {
  onAction?: Act
  roster?: string[]
  online?: boolean
  account?: boolean
}

interface Visibility {
  hud: boolean
  touch: boolean
}

export interface UI {
  box: HTMLElement
  ready: Promise<void>
  config: UIConfig
  readonly open: string | null
  speaker: Screens['speaker']
  touch: Touch
  onAction: Act
  onScreen?: () => void
  lockMenu(on: boolean): void
  warm(room?: Room | null): Promise<void>
  dark(on?: boolean): void
  rest(on: boolean): Promise<void>
  letters(): Promise<void>
  hud: HudControls
  update(real: number): void
  call(name: string, data?: CallData | number): Promise<void>
  hush(): void
  letterbox(on?: boolean): Promise<void>
  corners(side: number, rows: CornerRow[]): void
  prompt(text: string): Promise<void>
  toast(text: string, seconds?: number): Promise<void>
  title(data?: { best?: number }): void
  school(data?: School): void
  opponent(state: 'idle' | 'ready' | 'search'): void
  coach(data: Coach | null): void
  search(sign: SearchSign | null): void
  arena(state: ArenaState): void
  lobby(data: Lobby): void
  profile(profile: Profile | null): void
  select(data?: Selection): void
  versus: {
    (a: VersusPlayer, b: VersusPlayer, options?: Matchup): Promise<boolean>
    skip(): void
  }
  skip(on: boolean, device?: Device): void
  pause(data?: Pause): void
  moves(who: string): void
  settings(values?: Partial<UIConfig>): void
  options(values?: Partial<UIConfig>): void
  result(data: Partial<Result>): void
  resultLine(text: string): void
  set(values: Partial<UIConfig>): void
  rate(n: number | null, spent?: Spent): void
  drill(progress: DrillProgress | null): void
  floor(display: FloorDisplay | null, device: Device): void
  training(data: boolean | TrainingFrame): void
  finishers: {
    (items?: Finisher[], options?: FinisherOptions): Promise<void>
    remaining(fraction: number): void
    step(id: string, n: number, done?: boolean): void
  }
  cover(): Promise<void>
  close(): Promise<void>
  sound(state: boolean | { on: boolean }): void
  dispose(): void
}

export function createUI(
  root: HTMLElement | null,
  { onAction = () => {}, roster = WHO, online = false, account = false }: UIOptions = {},
): UI {
  if (!root) throw new Error('Missing UI root')
  const config: UIConfig = { ...defaults(), online },
    canvas = document.createElement('canvas')
  canvas.className = 'forge'
  canvas.setAttribute('aria-hidden', 'true')
  const foundry = createFoundry(canvas),
    hud = createHud(),
    calls = createCalls({ hud, foundry, roster }),
    up = el('i'),
    down = el('i'),
    film = el('div.film', { 'aria-hidden': 'true' }, up, down),
    tip = el('span', { role: 'status' }),
    sign = icon(SHUT),
    shut = el('div.shut', { role: 'button', tabindex: '0', 'aria-label': 'Close the hint' }, sign),
    say = el('div.say', tip, shut),
    help = el('div.prompt', say),
    news = el('div.toast', { role: 'status' }),
    box = el('div.ui', film, hud.box, calls.box)
  const act: Act = (...args) => ui.onAction(...args),
    nav = createNav()
  root.replaceChildren(box)
  const OVER = ['pause', 'moves', 'settings', 'options']
  let lent: Visibility | null = null
  const changed = (name: string | null) => {
    ui.onScreen?.()
    if (name) ui.rate(null)
    ui.speaker.show(!!name)
    kit.exit.show(name)
    if (!name) {
      if (lent?.hud) hud.show(true)
      if (lent?.touch) touch.show(true)
      lent = null
      return
    }
    lent = OVER.includes(name) ? lent || { hud: !!hud.shown, touch: touch.on } : null
    hud.show(false)
    touch.show(false)
  }
  const away = () => !!kit.now && !OVER.includes(kit.now.name),
    clean = () => {
      calls.clear()
      versus.clear()
      ui.finishers().catch(report)
      ui.prompt('').catch(report)
    }
  const kit = createScreens({ root: box, foundry, nav, act, config, changed, roster })
  box.append(canvas, news)
  const corners = createCorners(box)
  const touch = createTouch({ root: box, act, config })
  const signs = createFloorSigns({ root: box, act, free: touch.free, labels: (device) => kit.labels(0, device) })
  box.append(help, kit.front)
  const strip = createSearchStrip({ root: box, act })
  const lobby = createOnline({ kit, act }),
    choose = createSelect({ kit, foundry, nav, act, roster, online: account }),
    versus = createVersus({ layer: kit.layer, foundry }),
    bars = [move(up, { yp: -101 }), move(down, { yp: 101 })],
    hint = move(help, { y: 14, o: 0 }),
    cross = move(sign, { s: 1, o: 0.74 }),
    glide = move(shut, { x: 0 }),
    toast = move(news, { y: -10, o: 0 })
  const skill = el('strong'),
    reps = el('span'),
    command = el('div.cue', { role: 'status' }),
    principle = el('p')
  const schoolBack = el('button.lesson-exit', { type: 'button', onclick: () => act('pause') }, 'Lessons')
  const coach = el(
    'section.coach',
    { hidden: true, 'aria-label': 'Lesson' },
    el('div.progress', skill, reps),
    command,
    principle,
    schoolBack,
  )
  box.append(coach)
  const pass = turning('pass'),
    next = el(
      'div.skip',
      { role: 'button', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': 'Skip', onclick: () => act('skip') },
      pass.box,
    ),
    gone = move(next, { y: 8, o: 0 })
  let passing = false
  box.append(next)
  const enter = (e: KeyboardEvent) => {
    if (!/^(Enter|NumpadEnter|Space)$/.test(e.code) || e.repeat || kit.now || !(passing || versus.on)) return
    e.preventDefault()
    act('skip')
  }
  addEventListener('keydown', enter)
  const count = el('span.value'),
    rate = el('div.rate', { 'aria-hidden': 'true' }, count, el('span', 'fps')),
    digits = wheels(count, 3, { how: { f: 6, z: 1 }, align: 'right' }),
    shares = (['turn', 'code', 'draw', 'card'] as const).map((part) => {
      const ms = el('span.value')
      rate.append(el('span.share', ms, el('span', part)))
      return { part, roll: wheels(ms, 3, { how: { f: 6, z: 1 }, align: 'right' }) }
    }),
    rated = move(rate, { y: 6, o: 0 })
  box.append(rate)
  let wide: Visibility | null = null,
    turn = 0,
    driven = false,
    warm: Promise<void> | null = null,
    letters: Promise<void> | null = null,
    left = false,
    casts = 0,
    told = '',
    noted = false,
    room = [innerWidth, innerHeight]
  const size = () => {
    const w = box.clientWidth || innerWidth,
      h = box.clientHeight || innerHeight,
      k = Math.min(w / 1720, h / 968),
      tall = h > w,
      low = h < 520 && !tall
    room = [w, h]
    box.dataset.shape = tall ? 'tall' : low ? (w < 560 ? 'mini' : 'low') : 'wide'
    const d = tall || low ? 1 : clamp(k / 0.86, 0.58, 1)
    box.style.setProperty('--d', d.toFixed(4))
    box.toggleAttribute('data-tight', d < 0.94)
    box.style.setProperty('--u', clamp(k, 0.62, 2.4).toFixed(4))
    box.style.setProperty(
      '--s',
      (tall
        ? clamp(Math.min(w / 388, h / 760), 0.92, 2)
        : low
          ? clamp(Math.min(w / 900, h / 415), 0.78, 1.3)
          : clamp(k, 0.86, 2.4)
      ).toFixed(4),
    )
    foundry?.size(w, h)
    hud.size()
    digits.size()
    for (const { roll } of shares) roll.size()
    calls.size(w, h)
    touch.size(w, h)
    kit.size()
    versus.size()
  }
  let free: Room | null = null
  const hold = createHold(),
    step = async () => {
      await picture()
      await free?.(3)
      await hold.wait()
    }
  const cast = async (bite?: number, next: () => Promise<unknown> = step) => {
    const mine = ++casts,
      list: WordSpec[] = []
    for (const job of [calls.words, versus.words, ...kit.words([choose])]) {
      list.push(...job())
      await next()
      if (mine !== casts) return false
    }
    await foundry?.keep(list, bite, next)
    return mine === casts
  }
  const report = (error: unknown): void => console.warn('UI', error)
  const learn = async () => {
    for (const _ of lessons(roster)) await step()
  }
  const fit = () => {
    size()
    if (told) hinting()
    if (!warm) return
    const mine = ++casts
    later(0.6, () => {
      if (mine === casts) cast().catch(report)
    })
  }
  addEventListener('resize', fit)
  size()
  const ready = fonts().then(size),
    quiet = () => Promise.resolve()
  const lit = (on: boolean) => cross.to({ s: on ? 1.3 : 1, o: on ? 1 : 0.74 }, SNAP),
    leave = () => {
      ui.prompt('').catch(report)
      act('hint')
    }
  let line: { text: string; box: HTMLElement; at: Motion } | null = null
  const spell = (text: string) => {
    if (line?.text === text) return
    const old = line,
      seen = old && hint.at('o') > 0.05,
      a = seen && spot(say),
      box = el('span.hint_', keyed(text))
    line = { text, box, at: move(box, seen ? { y: 14, o: 0 } : { y: 0, o: 1 }) }
    if (!a || !old) {
      tip.replaceChildren(box)
      glide.set({ x: 0 })
      return
    }
    const x = glide.at('x')
    old.box.setAttribute('aria-hidden', 'true')
    old.box.classList.add('old')
    tip.append(box)
    const b = spot(say)
    for (const gone of tip.querySelectorAll<HTMLElement>('.old'))
      gone.style.left = (parseFloat(gone.style.left) || 0) + a.l - b.l + 'px'
    old.at.to({ y: -14, o: 0 }, SNAP, 0, () => old.box.remove())
    line.at.to({ y: 0, o: 1 }, SNAP)
    glide.set({ x: x + a.r - b.r })
    glide.to({ x: 0 }, SNAP)
  }
  const spot = (e: HTMLElement) => {
    let l = 0,
      t = 0
    for (let n: Element | null = e; n instanceof HTMLElement && n !== box; n = n.offsetParent) {
      l += n.offsetLeft
      t += n.offsetTop
    }
    return { l, t, r: l + e.offsetWidth, b: t + e.offsetHeight }
  }
  type Bounds = ReturnType<typeof spot>
  const meet = (a: Bounds, b: Bounds, air = 8) =>
    a.l < b.r + air && b.l < a.r + air && a.t < b.b + air && b.t < a.b + air
  const hinting = (done?: () => void) => {
    const content = news.firstChild
    const on =
      !!told && !(noted && content instanceof HTMLElement && [say, shut].some((e) => meet(spot(content), spot(e))))
    shut.style.pointerEvents = on ? 'auto' : 'none'
    nav.aside(on ? leave : null)
    if (!on) {
      shut.blur()
      lit(false)
    }
    hint.to(on ? { y: 0, o: 1 } : { y: 14, o: 0 }, SNAP, 0, done)
  }
  for (const [name, on] of [
    ['focus', true],
    ['pointerenter', true],
    ['blur', false],
    ['pointerleave', false],
  ] as const)
    shut.addEventListener(name, () => lit(on))
  shut.addEventListener('click', leave)
  shut.addEventListener('keydown', (e) => {
    if (!/^(Enter|NumpadEnter|Space)$/.test(e.code)) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) leave()
  })
  let plays = 0,
    dark = false
  const over = async (play: () => Promise<void>) => {
    await hold.wait()
    if (!plays++) Object.assign(root.style, { zIndex: 10, opacity: 0.004 })
    try {
      await play()
    } finally {
      if (!--plays) Object.assign(root.style, { zIndex: '', opacity: dark ? '0' : '' })
    }
  }
  const ui: UI = {
    get open() {
      return kit.now?.name ?? null
    },
    speaker: kit.speaker,
    box,
    ready,
    onAction,
    config,
    lockMenu(on) {
      box.inert = on
      nav.set(on ? null : kit.now)
    },
    dark(on = true) {
      dark = on
      if (!plays) root.style.opacity = on ? '0' : ''
      if (!on) learn().catch(report)
    },
    async rest(on: boolean) {
      hold.set(on)
      if (!on || !plays) return
      for (let i = 0; i < 2; i++) await picture()
      await free?.(0)
    },
    warm: (room: Room | null = null) =>
      (warm ||= (async () => {
        free = room
        await ready
        await Promise.all([over(() => hud.rehearse(step)), over(() => kit.rehearse(step, [choose]))])
        for (let i = 0; i < 2; i++) await picture()
        await room?.(0)
        free = null
      })()),
    letters: () =>
      (letters ||= (async () => {
        await ready
        while (!left && !(await cast(12, () => new Promise((go) => setTimeout(go)))));
      })()),
    hud: {
      show: (on = true) => hud.show(on),
      fresh: hud.fresh,
      gone: hud.gone,
      tag: (side, word) => {
        if (hud.shown && !away()) hud.tag(side, word)
      },
      combo: (side, hits, damage = 0) => {
        if (hud.shown && !away()) hud.combo(side, hits, damage)
      },
      set(s) {
        if (still && !driven) drive(1 / 60)
        if (!kit.now || hud.shown) hud.set(s)
        const p = s.localSide ? s.p2 : s.p1
        if (p) touch.ready(p.meter)
      },
    },
    update(real: number) {
      driven = true
      drive(real)
    },
    call(name: string, data) {
      if (away()) return quiet()
      if (/^(round|final|fight)/i.test(name)) hud.show(true)
      return calls.call(name, data)
    },
    hush() {
      calls.clear()
    },
    letterbox(on = true) {
      if (!!on === !!wide) return quiet()
      if (on) {
        wide = { hud: hud.shown !== false, touch: touch.on }
        hud.show(false)
        touch.show(false)
      } else {
        if (wide?.hud) hud.show(true)
        if (wide?.touch) touch.show(true)
        wide = null
      }
      bars[0].to({ yp: on ? 0 : -101 }, SOFT)
      return new Promise<void>((done) => bars[1].to({ yp: on ? 0 : 101 }, SOFT, 0, done))
    },
    corners,
    prompt(text) {
      told = text || ''
      if (told) spell(told)
      return new Promise<void>(hinting)
    },
    toast(text: string, seconds = 1.8) {
      const mine = ++turn,
        from = wide ? 1 : -1
      news.classList.toggle('low', !!wide)
      const content = el('span', keyed(text))
      news.replaceChildren(content)
      noted = true
      if (told) hinting()
      touch.calm(!!text && touch.on && meet(spot(content), spot(touch.stop), 2), 'note')
      toast.set({ y: from * 10 })
      toast.to({ y: 0, o: 1 }, SNAP)
      return new Promise<void>((go) =>
        later(seconds, () => {
          if (mine === turn) {
            noted = false
            touch.calm(false, 'note')
            toast.to({ y: from * 8, o: 0 }, SNAP)
            if (told) hinting()
          }
          go()
        }),
      )
    },
    title(d) {
      clean()
      kit.show('title', d)
    },
    school(d) {
      clean()
      kit.show('school', d)
    },
    opponent(state) {
      if (kit.now?.name === 'result') kit.now.opponent?.(state)
    },
    search(sign) {
      strip.set(sign)
    },
    coach(d) {
      coach.hidden = !d
      if (!d) return
      coach.dataset.state = d.state
      skill.textContent = d.name
      reps.textContent =
        d.wins + ' / 3' + '   ·   ' + (d.speed === 1 ? 'Match speed' : Math.round(d.speed * 100) + '% speed')
      command.replaceChildren(...keyed(d.line))
      principle.textContent = d.why
    },
    arena: (d) => kit.arenas.set(d),
    lobby(d) {
      clean()
      lobby(d)
    },
    profile(p) {
      choose.profile(p)
    },
    select(d) {
      clean()
      choose.fill(d || {})
      if (kit.now !== choose) kit.open(choose)
      else choose.came?.()
    },
    versus: Object.assign(
      (a: VersusPlayer, b: VersusPlayer, o?: Matchup) => {
        clean()
        kit.close().catch(report)
        hud.show(false)
        touch.show(false)
        return versus.show(a, b, o)
      },
      { skip: () => versus.clear() },
    ),
    skip(on, device) {
      if (on)
        pass.set(device || nav.device, () =>
          device === 'touch' ? ['Skip'] : [...keyed(device === 'pad' ? '[A]' : '[Enter]'), 'Skip'],
        )
      passing = !!on
      next.style.pointerEvents = on ? 'auto' : 'none'
      next.setAttribute('aria-hidden', String(!on))
      gone.to(on ? { y: 0, o: 1 } : { y: 8, o: 0 }, SNAP)
    },
    pause(d) {
      kit.show('pause', d)
    },
    moves(who) {
      kit.show('moves', { who }, !!kit.now)
    },
    settings(values) {
      if (values) ui.set(values)
      kit.show('settings', {}, !!kit.now)
    },
    options(values) {
      if (values) ui.set(values)
      kit.show('options', {}, !!kit.now)
    },
    result(d) {
      clean()
      kit.show('result', d)
    },
    resultLine(text) {
      if (kit.now?.name === 'result') kit.now.say?.(text)
    },
    set(values) {
      Object.assign(config, values)
      if (values.keys) config.keys = values.keys.map((k) => ({ ...k }))
      kit.refresh()
    },
    rate(n, spent) {
      if (n == null) return rated.to({ y: 6, o: 0 }, SNAP)
      const still = rated.at('o') < 0.05
      digits.set(n, still)
      for (const { part, roll } of shares) roll.set(spent?.[part] ?? 0, still)
      rated.to({ y: 0, o: 1 }, SNAP)
    },
    drill: kit.panel.drill,
    floor(d, device) {
      const active = kit.now ? null : d
      touch.hall(!!active)
      signs.set(active, device, room[0], room[1])
    },
    training(d) {
      box.toggleAttribute('data-training', d !== false)
      kit.panel.show(d !== false)
      if (d && d !== true) kit.panel.set(d)
    },
    finishers: Object.assign(
      (items: Finisher[] = [], o?: FinisherOptions) => {
        const on = !!items?.length
        touch.calm(on)
        if (on) hud.show(false)
        else calls.clear('finish')
        return kit.finish.show(items, o)
      },
      {
        remaining: kit.finish.remaining,
        step(id: string, n: number, done = false) {
          if (done) calls.clear('finish')
          kit.finish.step(id, n, done)
        },
      },
    ),
    cover,
    close: () => kit.close(),
    touch,
    sound(state) {
      config.sound = typeof state === 'boolean' ? state : state.on
      kit.refresh()
    },
    dispose() {
      left = true
      casts++
      removeEventListener('resize', fit)
      removeEventListener('keydown', enter)
      nav.dispose()
      touch.dispose()
      root.replaceChildren()
    },
  }
  return ui
}
