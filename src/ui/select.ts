import type { Act, Matchup, Selection, VersusPlayer } from './contracts.ts'
import type { Profile } from '../game/online.ts'
import type { Screens } from './screens.ts'
import type { Nav } from './nav.ts'
import type { Sheet } from './sheet.ts'
import type { Foundry, WordSpec } from './forge.ts'
import { first } from '../game/ladder.ts'
import { move, later, SNAP, SOFT, HIT } from './spring.ts'
import { el } from './dom.ts'
import { words, turning } from './controls.ts'
import { arrow, cap } from './glyphs.ts'
import { casting, unseen } from './casting.ts'
import { LINES, NAME, WHO, oddOne, strengths } from './facts.ts'
import { marker } from './mark.ts'
import { fonts } from './fonts.ts'

interface SelectOptions {
  kit: Screens
  foundry: Foundry | null
  nav: Nav
  act: Act
  roster?: string[]
  online?: boolean
}

export function createSelect({
  kit,
  foundry,
  nav,
  act,
  roster: ids,
  online = false,
}: SelectOptions): Sheet & { profile(p: Profile | null): void } {
  const s = kit.sheet('select', { label: 'Choose your fighter', scrim: 'both' })
  const with_ = ['', '']
  let mode = 'ladder',
    mirror = false,
    at = [0, 1],
    done = [false, false],
    ended = false,
    shown = false,
    last = 0
  const WHO = ids || ['sable', 'mako'],
    facts = WHO.map((id: string) => strengths(id, WHO))
  let profile: Profile | null = null
  const save = el('button', { type: 'button', onclick: () => act('saveFighter', { fighter: WHO[at[0]] }) })
  const edit = el('button', { type: 'button', onclick: () => act('editProfile') })
  const account = el('div.save-pick', { hidden: !online }, save, edit)
  account.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
  })
  s.box.append(account)
  s.put(account, { x: 0, y: -14 })
  const setProfile = (p: Profile | null) => {
    profile = p
    const fighter = WHO[at[0]]
    save.textContent =
      profile?.fighter === fighter
        ? NAME(fighter) + ' saved'
        : profile
          ? 'Save ' + NAME(fighter)
          : 'Sign up to save ' + NAME(fighter)
    edit.hidden = !profile
    edit.textContent = profile ? 'Edit @' + profile.handle : ''
  }
  const sides = [0, 1].map((i) => {
    const tag = words('tag_', ''),
      name = el('h2.cast', { 'aria-live': 'polite' }),
      line = words('line_', ''),
      stats = facts[0].map(([label]) => {
        const b = el('i'),
          m = move(b, { sx: 0.1 })
        return { label, m, e: el('div.stat', el('span', label), el('span.gauge', b)) }
      }),
      odd = turning('odd'),
      skill = el('div.stat.skill', el('span', 'Skill'), odd.box),
      box = el(
        'section.pick.' + (i ? 'p2' : 'p1'),
        tag.box,
        name,
        line.box,
        el(
          'div.stats',
          stats.map((q) => q.e),
          skill,
        ),
      )
    s.box.append(box)
    s.put(box, { x: i ? 50 : -50 })
    return {
      box,
      tag,
      name,
      line,
      stats,
      odd,
      skill,
      cast: casting(foundry, name, '', { px: 'high', align: i ? 'right' : 'left', gap: 0.005 }, { heat: 1.2, pour: 0 }),
    }
  })
  const names = WHO.map((w: string, k: number) =>
      el(
        'div.name_',
        {
          role: 'button',
          tabindex: '-1',
          'aria-label': NAME(w),
          'data-who': w,
          onclick: () => {
            const i = now()
            if (at[i] === k) lock(i)
            else turn(i, k - at[i])
          },
        },
        el('span', NAME(w)),
      ),
    ),
    row = el('div.names', names),
    marks = ['', 'warm'].map((tone) =>
      marker(
        row,
        names.map((e) => e.firstChild),
        { tone },
      ),
    )
  const now = () => (done[0] && mode !== 'ladder' ? 1 : 0),
    side = (way: string, text: string, by: number) =>
      el('span.nudge', { role: 'button', 'aria-label': text, onclick: () => turn(now(), by) }, arrow(way)),
    roster = el(
      'div.roster' + (WHO.length > 4 ? '.many' : ''),
      side('left', 'Previous', -1),
      row,
      side('right', 'Next', 1),
    )
  s.box.append(roster)
  s.put(roster, { x: 0, y: 30, wait: 0.1 })

  const GO: Record<string, string> = {
      ladder: 'Fight',
      training: 'Train',
      school: 'Learn',
      online: 'Join',
      versus: 'Lock in',
    },
    goes = words('goes', GO.ladder),
    glow = el('i.hot'),
    key = turning('by'),
    plate = el('div.go_', { role: 'button', tabindex: '0', onclick: () => lock(now()) }, glow, goes.box),
    go = el('div.go', plate, key.box),
    press_ = move(plate, { s: 1 }),
    heat = move(glow, { o: 0 })
  s.box.append(go)
  s.put(go, { x: 0, y: 30, wait: 0.16 })
  const lit = (on: string | boolean) => press_.to({ s: on ? 1.05 : 1 }, SNAP)
  for (const [name, on] of [
    ['focus', true],
    ['pointerenter', true],
    ['blur', false],
    ['pointerleave', false],
  ] as const)
    plate.addEventListener(name, () => lit(on))

  const press = (i: number) => {
    return nav.device === 'touch' ? '' : `, press ${with_[i] === 'pad' ? 'A' : i ? 'Enter' : 'J'}`
  }
  const skills = (i: number) => {
    const o = oddOne(WHO[at[i]]),
      mine = i === 0 || mode === 'versus',
      L = kit.labels(i)
    if (!o) return
    sides[i].skill.classList.toggle('keyed', mine)
    sides[i].skill.setAttribute('aria-label', 'Skill ' + o.name)
    sides[i].odd.set([o.name, mine, ...o.steps.map((k) => L[k] || k)].join(), () => [
      ...(mine ? kit.signs(o.steps, L, i ? -1 : 1) : []),
      el('b', o.name),
    ])
  }
  const tags = () => {
    setProfile(profile)
    sides.forEach((d, i) => {
      const seat =
        mode === 'versus'
          ? `Player ${i + 1}${press(i)}`
          : i
            ? mode === 'school'
              ? 'Partner'
              : mode === 'training'
                ? 'Dummy'
                : 'Opponent'
            : 'You'
      d.tag.set(done[i] ? 'Ready' : seat)
      skills(i)
    })
    const by = nav.device === 'pad' ? 'A' : nav.device === 'keys' ? 'Enter' : ''
    goes.set(GO[mode] || GO.ladder)
    plate.setAttribute('aria-label', goes.text)
    key.set(mode === 'versus' ? '' : by, () => (by && mode !== 'versus' ? [cap(by)] : []))
  }
  const mark = (now?: boolean) =>
    marks.forEach((m, i) => {
      m.to(at[i], now, at[0] === at[1] ? [i / 2, (i + 1) / 2] : [0, 1])
      m.show(i === 0 || mode === 'versus')
    })
  const narrow = (box: HTMLElement) => {
    for (const w of box.children) {
      if (!(w instanceof HTMLElement)) continue
      w.style.fontStretch = ''
      for (const n of [84, 78, 72, 66, 62]) {
        if (!w.textContent || w.scrollHeight <= box.clientHeight + 1) break
        w.style.fontStretch = n + '%'
      }
    }
  }
  const show = (i: number, now?: boolean) => {
    if (i === 1 && mode === 'online') {
      sides[i].cast.hide()
      return
    }
    const w = WHO[at[i]],
      d = sides[i]
    d.box.dataset.who = w
    d.name.setAttribute('aria-label', NAME(w))
    d.line.set(LINES[w]?.line || '')
    narrow(d.line.box)
    d.stats.forEach((q, k: number) => {
      const v = facts[at[i]][k][1]
      q.m.to({ sx: v }, { f: 2.6, z: 0.74 }, now ? 0.25 + k * 0.05 : k * 0.03)
      q.e.setAttribute('aria-label', `${q.label} ${Math.round(v * 10)} of 10`)
    })
    if (d.cast.text === NAME(w).toUpperCase() && d.cast.slot) return
    d.cast.hide({ f: 4, x: i ? 120 : -120 })
    d.cast.text = NAME(w).toUpperCase()
    if (shown)
      d.cast.show({ heat: 1.15, pour: 0 }, (c) => {
        c.v.to({ pour: 1 }, { f: 1.9, z: 1 })
        c.v.to({ heat: 0 }, { f: 1.1, z: 1 }, 0.12)
        c.v.to({ sweep: 1.8 }, { f: 0.7, z: 1 }, 0.3)
      })
  }
  const aim = (again = 8) => {
    const f = names[at[now()]]
    for (const e of names) e.tabIndex = e === f ? 0 : -1
    f.focus({ preventScroll: true })
    if (again && document.activeElement !== f)
      later(0.1, () => {
        if (kit.now === s && !s.box.contains(document.activeElement)) aim(again - 1)
      })
  }
  const turn = (i: number, by: number) => {
    if (done[i] || ended || !by) return
    const n = WHO.length
    if (!mirror && n === 2 && done[1 - i]) return marks[i].nudge(Math.sign(by))
    at[i] = (at[i] + by + n) % n
    if (mode !== 'versus') at[1] = WHO.indexOf(first(WHO[at[0]]))
    else if (!mirror && n === 2) at[1 - i] = 1 - at[i]
    show(0)
    show(1)
    tags()
    mark()
    aim()
    act('hover', { p1: WHO[at[0]], p2: WHO[at[1]], side: i })
  }
  const lock = (i: number) => {
    if (done[i] || ended) return
    done[i] = true
    marks[i].flash()
    heat.set({ o: 1 }).to({ o: 0 }, { f: 1.5, z: 1 })
    press_.kick({ s: -1.6 }, HIT)
    const c = sides[i].cast.slot
    if (c) {
      c.v.set({ heat: 1.3 }).to({ heat: 0 }, { f: 0.62, z: 1 })
      c.v.kick({ scale: 0.9 }, HIT)
      c.v.to({ scale: 1 }, HIT)
      c.spark(70, 0.8)
    }
    tags()
    if (mode !== 'versus' && !(mirror && mode === 'training')) done[1] = true
    if (done[0] && done[1]) {
      ended = true
      tags()
      const mine = ++last
      later(0.6, () => {
        if (ended && mine === last) act('pick', { p1: WHO[at[0]], p2: WHO[at[1]], mode })
      })
    } else aim()
  }
  nav.watch(() => {
    if (kit.now === s) tags()
  })
  s.on = (cmd, { player = 0, device }) => {
    const i = mode === 'versus' ? (player < 0 ? 0 : player > 1 ? 1 : player) : done[0] ? 1 : 0
    if (device && device !== with_[i]) {
      with_[i] = device
      tags()
    }
    if (cmd === 'left' || cmd === 'right') turn(i, cmd === 'left' ? -1 : 1)
    else if (cmd === 'up' || cmd === 'down') turn(i, 1)
    else if (cmd === 'ok') lock(mode === 'versus' && done[i] && !mirror ? 1 - i : i)
    else if (cmd === 'back') {
      const k = mode === 'versus' ? i : done[0] ? 0 : i
      ended = false
      if (done[k]) {
        done[k] = false
        if (mode !== 'versus') done[1] = false
        tags()
        aim()
      } else act('back', { from: 'select' })
    }
    return true
  }
  s.fill = (d: Selection = {}) => {
    mode = d.mode || 'ladder'
    mirror = !!d.mirror
    s.box.classList.toggle('online-choice', mode === 'online')
    const a = WHO.indexOf(d.p1 ?? ''),
      b = WHO.indexOf(d.p2 ?? '')
    at = [a < 0 ? 0 : a, b < 0 ? (a === 1 ? 0 : 1) : b]
    if (!mirror && at[0] === at[1]) at[1] = (at[0] + 1) % WHO.length
    done = [false, false]
    ended = false
    tags()
  }
  s.came = () => {
    account.inert = false
    marks.forEach((m) => m.size())
    mark(true)
    fonts()
      .then(() => {
        if (kit.now !== s) return
        shown = true
        sides.forEach((q) => {
          q.cast.text = ''
        })
        later(0.12, () => {
          if (kit.now !== s) return
          show(0, true)
          show(1, true)
        })
      })
      .catch((error: unknown) => console.warn('Select', error))
    later(0.2, () => {
      if (kit.now === s) aim()
    })
  }
  s.went = () => {
    account.inert = true
    shown = false
    ended = false
    sides.forEach((q, i) => {
      q.cast.hide({ x: i ? 90 : -90 })
      q.stats.forEach((t) => t.m.to({ sx: 0.1 }, SNAP))
    })
  }
  s.words = () => WHO.flatMap((w: string) => sides.map((d) => d.cast.spec(NAME(w).toUpperCase())))
  s.fit = () => {
    marks.forEach((m) => m.size())
    mark(true)
    sides.forEach((q) => {
      q.cast.size()
      narrow(q.line.box)
    })
  }
  return Object.assign(s, { profile: setProfile })
}

interface Versus {
  size(): void
  words: () => WordSpec[]
  readonly on: boolean
  clear(): void
  show(a: VersusPlayer, b: VersusPlayer, options?: Matchup): Promise<boolean>
}

export function createVersus({ layer, foundry }: { layer: HTMLElement; foundry: Foundry | null }): Versus {
  const number = el('span'),
    notches = el('div.rungs', { 'aria-hidden': 'true' }),
    progress = el('div.ladder', number, notches)
  const rise = move(progress, { y: -14, o: 0 })
  const over = el('i.half.a'),
    under = el('i.half.b'),
    nameA = el('h2.cast'),
    nameB = el('h2.cast'),
    leadA = words('lead'),
    leadB = words('lead'),
    one = el('div.one', nameA, leadA.box),
    two = el('div.two', nameB, leadB.box),
    box = el('section.versus', { role: 'status', hidden: true }, el('div.slash', over, under), progress, one, two)
  layer.append(box)
  const m = {
    over: move(over, { xp: -30, yp: -46, o: 0 }),
    under: move(under, { xp: 30, yp: 46, o: 0 }),
    a: move(leadA.box, { x: -40, o: 0 }),
    b: move(leadB.box, { x: 40, o: 0 }),
  }
  let casts: ReturnType<typeof casting>[] = [],
    turn = 0,
    done: ((shown: boolean) => void) | null = null
  const info = (p: VersusPlayer) => {
    const { who, name, line } = typeof p === 'string' ? { who: p, name: '', line: '' } : p
    return { name: (name || NAME(who)).toUpperCase(), role: line || LINES[who]?.role || '' }
  }
  const leave = () => {
    rise.to({ y: -14, o: 0 }, SNAP)
    const mine = turn,
      go = done,
      [x, y] = casts
    casts = []
    done = null
    x?.hide({ x: -420 })
    y?.hide({ x: 420 })
    m.a.to({ x: -60, o: 0 }, SNAP)
    m.b.to({ x: 60, o: 0 }, SNAP)
    m.over.to({ yp: -46, o: 0 }, { f: 1.7, z: 1 })
    m.under.to({ yp: 46, o: 0 }, { f: 1.7, z: 1 })
    later(0.7, () => {
      if (mine === turn) box.hidden = true
    })
    go?.(true)
  }
  return {
    size() {
      for (const c of casts) c.size()
    },
    words: () =>
      unseen(box, () =>
        WHO.flatMap((w) =>
          [nameA, nameB].map((p) => casting(foundry, p, NAME(w).toUpperCase(), { px: 'high', weight: 900 }).spec()),
        ),
      ),
    get on() {
      return !!done
    },
    clear() {
      if (done) leave()
    },
    show(a: VersusPlayer, b: VersusPlayer, { hold = 1.7, ladder }: Matchup = {}) {
      this.clear()
      const mine = ++turn,
        A = info(a),
        B = info(b)
      box.hidden = false
      box.setAttribute('aria-label', `${A.name} against ${B.name}`)
      leadA.now.textContent = A.role
      leadB.now.textContent = B.role
      progress.hidden = !ladder
      if (ladder) {
        const { fight, total } = ladder,
          endless = fight > total
        number.textContent = endless ? 'Endless' : `Fight ${fight} of ${total}`
        notches.replaceChildren(
          ...Array.from({ length: total }, (_, i) => el('i' + (i + 1 === fight ? '.here' : i < fight ? '.lit' : ''))),
        )
        rise.set({ y: -14, o: 0 }).to({ y: 0, o: 1 }, SOFT, 0.16)
      }
      return fonts().then(
        () =>
          new Promise<boolean>((go) => {
            if (mine !== turn) return go(false)
            done = go
            const still = () => mine === turn && done === go
            for (const [w, d] of [
              [m.over, -1],
              [m.under, 1],
            ] as const) {
              w.set({ xp: 30 * d, yp: 46 * d })
              w.to({ xp: 0, yp: 0 }, { f: 2.1, z: 0.92 })
              w.to({ o: 1 }, { f: 4, z: 1 })
            }
            const come = (place: HTMLElement, text: string, side: number) => {
              const c = casting(
                foundry,
                place,
                text,
                { px: 'high', align: side < 0 ? 'left' : 'right', weight: 900 },
                { heat: 1.45, x: side * 620, fade: 0 },
                (w) => {
                  w.v.to({ x: 0 }, { f: 2.7, z: 0.9 })
                  w.v.to({ fade: 1 }, { f: 6, z: 1 })
                  w.v.to({ heat: 0 }, { f: 0.62, z: 1 }, 0.22)
                  w.v.to({ sweep: 1.8 }, { f: 0.5, z: 1 }, 0.5)
                  later(0.2, () => w.spark(90, 0.9, -side))
                },
              )
              c.show()
              casts.push(c)
              return c
            }
            come(nameA, A.name, -1)
            later(0.09, () => still() && come(nameB, B.name, 1))
            m.a.set({ x: -40 })
            m.b.set({ x: 40 })
            later(0.34, () => still() && m.a.to({ x: 0, o: 1 }, SOFT))
            later(0.42, () => still() && m.b.to({ x: 0, o: 1 }, SOFT))
            later(hold, () => still() && leave())
          }),
      )
    },
  }
}
