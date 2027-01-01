import type { Labels, Pause } from './contracts.ts'
import type { Nav } from './nav.ts'
import type { BasicMove } from './facts.ts'
import type { Sheet } from './sheet.ts'
import { move, springs, later, SNAP, SOFT } from './spring.ts'
import { el, clamp, element } from './dom.ts'
import { words } from './controls.ts'
import { basics, combos, endings, moveList, NAME } from './facts.ts'
import { marker } from './mark.ts'

interface MovesOptions {
  nav: Nav
  roster: string[]
  back: (from: string) => void
  active: (screen: Sheet) => boolean
  labels: () => Labels
  signs: (steps: string[], labels: Labels) => HTMLElement[]
}

export function moveScreen(s: Sheet, { nav, roster: WHO, back, active, labels, signs }: MovesOptions): Sheet {
  const h = words('big', 'Moves'),
    tabs = el('div.tabs', { role: 'tablist' }),
    roll = el('div.scroll', { tabindex: '-1' }),
    bar = scrollbar(roll)
  s.box.append(el('div.col.wide', el('div.line', h.box, tabs), el('div.rolls', roll, bar.box)))
  s.put(h.box)
  s.put(tabs, { wait: 0.03 })
  let who = WHO[0],
    at = 0
  const tab = WHO.map((w) => {
    const e = el(
      'span.tab',
      { role: 'tab', tabindex: '-1', 'aria-selected': 'false', onclick: () => turn(w) },
      el('span', NAME(w)),
    )
    return e
  })
  tabs.append(...tab)
  const plate = marker(
    tabs,
    tab.map((e) => e.firstChild),
  )
  const pages = WHO.map((w) => {
    const page = el('div.page', { role: 'table', 'aria-label': NAME(w) })
    const m = move(page, { x: 0, o: 0 })
    roll.append(page)
    return { page, m }
  })
  const cell = (kind: string, text: string) => el('span.' + kind, { role: 'cell' }, text),
    row = (kind: string, name: string, ...more: HTMLElement[]) =>
      el('div.mv' + kind, { role: 'row' }, el('span.nm', { role: 'rowheader' }, name), ...more),
    keys = (steps: string[], L: Labels) => el('span.in', { role: 'cell' }, signs(steps, L))
  const write = () => {
    const L = labels(),
      title = (text: string) => el('h3.head', text),
      told = ([name, steps, text]: BasicMove) => row('.say', name, keys(steps, L), cell('tx', text))
    const table = ([group, rows]: ReturnType<typeof moveList>[number]) => [
      row(
        '.top',
        group,
        cell('in', ''),
        cell('tx.more', ''),
        ...['Damage', 'Start', 'On block'].map((t, k) => cell('n' + (k ? '.more' : ''), t)),
        cell('g.more', 'Block'),
      ),
      ...rows.map((r) =>
        row(
          r.says ? '.does' : '',
          r.name,
          keys(r.steps, L),
          cell('tx', r.says),
          cell('n', String(r.damage)),
          cell('n.more', String(r.start)),
          cell('n.more.' + (r.even[0] === '+' ? 'plus' : r.even ? 'minus' : 'none'), r.even || '·'),
          cell('g.more', r.guard),
        ),
      ),
    ]
    pages.forEach(({ page }, i) => {
      const who = WHO[i],
        tables = moveList(who)
      page.replaceChildren(
        title('Basics'),
        ...basics(who).map(told),
        ...tables.slice(0, -1).flatMap(table),
        title('Last rites'),
        ...endings(who).map((f, n) => told([f.name, f.steps, n ? '' : 'When your rival sways at the end.'])),
        title('Combos'),
        ...combos(who).map((c, n) =>
          row(
            '.run',
            `Combo ${n + 1}`,
            el(
              'span.in',
              { role: 'cell' },
              c.map((steps) => el('span.hit_', signs(steps, L))),
            ),
          ),
        ),
        ...table(tables[tables.length - 1]),
      )
    })
  }
  const turn = (w: string, now?: boolean) => {
    const i = WHO.indexOf(w),
      d = i > WHO.indexOf(who) ? 1 : -1,
      same = w === who
    who = w
    tab.forEach((e, k) => {
      e.setAttribute('aria-selected', String(k === i))
      e.tabIndex = k === i ? 0 : -1
    })
    plate.to(i, now)
    pages.forEach((p, k) => {
      if (k === i) {
        if (!same) p.m.set({ x: 40 * d })
        p.m.to({ x: 0, o: 1 }, SOFT)
      } else p.m.to({ x: -40 * d, o: 0 }, SNAP)
      p.page.setAttribute('aria-hidden', String(k !== i))
    })
    if (!now) bar.look()
  }
  const glide = springs({ y: 0 }, ({ y }) => {
    if (active(s)) roll.scrollTop = y
  })
  s.on = (cmd: string) => {
    if (cmd === 'back') back('moves')
    else if (cmd === 'left' || cmd === 'right')
      turn(WHO[(WHO.indexOf(who) + (cmd === 'left' ? WHO.length - 1 : 1)) % WHO.length])
    else if (cmd === 'up' || cmd === 'down') {
      at = clamp(
        (Math.abs(roll.scrollTop - glide.at('y')) > 2 ? roll.scrollTop : glide.goal('y')) + (cmd === 'up' ? -90 : 90),
        0,
        Math.max(0, roll.scrollHeight - roll.clientHeight),
      )
      if (Math.abs(roll.scrollTop - glide.at('y')) > 2) glide.set({ y: roll.scrollTop })
      glide.to({ y: at }, SOFT)
    }
    return true
  }
  s.fill = (d: Pick<Pause, 'who'> = {}) => {
    if (!d.who || !WHO.includes(d.who)) return
    if (active(s)) turn(d.who)
    else who = d.who
  }
  s.came = () => {
    write()
    plate.size()
    turn(who, true)
    plate.show(true)
    roll.scrollTop = 0
    glide.set({ y: 0 })
    bar.look()
    later(0.16, () => active(s) && tab[WHO.indexOf(who)].focus({ preventScroll: true }))
  }
  s.fit = () => {
    plate.size()
    bar.look()
  }
  nav.watch(() => active(s) && write())
  return s
}

export function scrollbar(roll: HTMLElement): { box: HTMLElement; look(): void } {
  const grip = el('i'),
    box = el('span.bar_', grip),
    g = springs({ y: 0, h: 100, o: 0 }, ({ y, h, o }) => {
      grip.style.transform = `translate3d(0,${y.toFixed(1)}px,0) scaleY(${(h / 100).toFixed(4)})`
      box.style.opacity = o.toFixed(3)
    })
  let more = false
  const go = () => {
    const a = roll.scrollHeight,
      b = roll.clientHeight
    g.to({ y: more ? (roll.scrollTop / a) * b : 0, h: more ? (b * b) / a : b, o: more ? 1 : 0 }, { f: 7, z: 1 })
  }
  const look = () => {
    const y = roll.scrollTop
    roll.classList.remove('more')
    more =
      Math.max(...[...roll.children].map((c) => element(c)).map((c) => c.offsetTop + c.offsetHeight)) - roll.offsetTop >
      roll.clientHeight + 2
    roll.classList.toggle('more', more)
    if (more) roll.scrollTop = y
    go()
  }
  roll.addEventListener('scroll', go, { passive: true })
  return { box, look }
}
