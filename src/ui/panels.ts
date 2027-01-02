import type { Device } from '../game/keys.ts'
import type { Finisher } from '../sim/types.ts'
import type { Act, DrillProgress, FinisherOptions, Labels, TrainingFrame, UIConfig } from './contracts.ts'
import type { Motion } from './spring.ts'
import type { Words } from './controls.ts'
import { move, SNAP, SOFT, HIT } from './spring.ts'
import { el, clamp } from './dom.ts'
import { turning, words } from './controls.ts'
import { combos, plain, titled, verdict } from './facts.ts'

interface PanelOptions {
  layer: HTMLElement
  front: HTMLElement
  act: Act
  config: UIConfig
  open: () => boolean
  labels: (player: number, device?: Device) => Labels
  signs: (steps: string[], labels: Labels, face?: number) => HTMLElement[]
}
interface Card {
  id: string
  e: HTMLElement
  steps: HTMLElement[]
  lit: Motion[]
  cm: Motion
}
interface TrainingPanel {
  drill: (progress: DrillProgress | null) => void
  look(): void
  show(on: boolean): void
  set(frame: TrainingFrame): void
}
interface Panels {
  panel: TrainingPanel
  finish: {
    show(items: Finisher[], options?: FinisherOptions): Promise<void>
    remaining: (fraction: number) => void
    step(id: string, n: number, done?: boolean): void
  }
}
export function createPanels({ layer, front, act, config, open, labels, signs }: PanelOptions): Panels {
  const finish = (() => {
    const HOW = { touch: 'Tap one', pad: 'Press the buttons in order', keys: 'Press the keys in order or click one' }
    const row = el('div.fin.pair'),
      line = el('i.left'),
      seconds = el('span.seconds', { 'aria-hidden': 'true' }),
      time = el('div.time', line, seconds),
      how = el('p.how', { role: 'status' }),
      box = el('div.finish', { role: 'group', 'aria-label': 'Finisher' }, how, row, time),
      m = move(box, { y: 26, o: 0 }),
      t = move(line, { sx: 1 }),
      mt = move(time, { o: 1 }),
      mh = move(how, { o: 1 })
    front.append(box)
    let cards: Card[] = [],
      duration = 0
    return {
      show(
        items: Finisher[],
        { face = 1, player = 0, device, time: last = 0, restore = false, teach = false }: FinisherOptions = {},
      ) {
        if (!items?.length) {
          m.to({ y: 20, o: 0 }, SNAP)
          cards.forEach((c) => (c.e.style.pointerEvents = 'none'))
          return Promise.resolve()
        }
        box.classList.remove('picked', 'urgent')
        if (!restore) duration = last
        seconds.textContent = last.toFixed(1) + 's'
        how.hidden = !teach
        how.textContent = teach ? HOW[device ?? 'keys'] : ''
        for (const part of [mt, mh]) part.set({ o: 1 })
        cards = items.map((f, i: number) => {
          const steps = signs(f.keys, labels(player, device), face),
            lit = steps.map((e) => {
              const hot = el(
                'i.hot',
                [...e.childNodes].map((n) => n.cloneNode(true)),
              )
              e.append(hot)
              return move(hot, { o: 0 })
            })
          const e = el(
              'div.card',
              { role: 'button', tabindex: '-1', onclick: () => act('finisher', { id: f.id }) },
              el('b.nm', plain(f.name || f.id)),
              el('span.in', steps),
            ),
            cm = move(e, { x: i ? 24 : -24, o: 0 })
          if (restore) cm.set({ x: 0, o: 1 })
          else cm.to({ x: 0, o: 1 }, SOFT, 0.06 + i * 0.05)
          return { id: f.id, e, steps, lit, cm }
        })
        row.replaceChildren(...cards.map((c) => c.e))
        t.set({ sx: 1 })
        if (restore) m.set({ y: 0, o: 1 })
        else m.set({ y: 26 }).to({ y: 0, o: 1 }, SOFT)
        return Promise.resolve()
      },
      remaining(fraction: number) {
        const left = duration * clamp(fraction)
        const text = (Math.ceil(left * 10) / 10).toFixed(1) + 's'
        if (seconds.textContent !== text) seconds.textContent = text
        box.classList.toggle('urgent', left <= 1.5)
        t.set({ sx: clamp(fraction) })
      },
      step(id: string, n: number, done = false) {
        for (const c of cards) {
          const mine = c.id === id,
            active = mine && n > 0
          c.e.classList.toggle('active', active)
          c.e.classList.toggle('other', !mine && n > 0)
          c.lit.forEach((h, i: number) => {
            c.steps[i].classList.toggle('next', active && i === n)
            h.to({ o: mine && i < n ? 1 : 0 }, i < n ? HIT : SNAP)
          })
          if (done) {
            c.e.style.pointerEvents = 'none'
            c.cm.to(
              {
                o: mine ? 1 : 0,
                x: mine ? row.offsetLeft + row.offsetWidth / 2 - c.e.offsetLeft - c.e.offsetWidth / 2 : 0,
              },
              mine ? SOFT : SNAP,
            )
          }
        }
        if (done) {
          box.classList.add('picked')
          mt.to({ o: 0 }, SNAP)
          mh.to({ o: 0 }, SNAP)
        }
      },
    }
  })()

  const panel = (() => {
    const cells = (
        [
          ['start', 'Start'],
          ['active', 'Active'],
          ['recover', 'Recover'],
          ['damage', 'Damage'],
          ['hit', 'On hit'],
          ['block', 'On block'],
        ] as const
      ).map(([k, text]) => {
        const v = words('v', '·')
        return { k, v, e: el('div.c.c-' + k, v.box, el('span.t', text)) }
      }),
      name = words('nm', ''),
      told = turning('verdict'),
      box = el(
        'div.numbers',
        { 'aria-hidden': 'true' },
        name.box,
        cells.map((c) => c.e),
        told.box,
      ),
      m = move(box, { y: 20, o: 0 })
    layer.append(box)
    const rows = turning('steps'),
      cue = el('div.drill', rows.box),
      mc = move(cue, { y: -10, o: 0 })
    layer.append(cue)
    let progress: DrillProgress | null = null,
      row: { say: Words; links: { e: HTMLElement; set: (now: string) => void }[]; box: HTMLElement }
    const step = (keys: () => HTMLElement[]) => {
      const lit = el('span.k-lit', { 'aria-hidden': 'true' }, keys()),
        hot = el('span.k-done', { 'aria-hidden': 'true' }, keys()),
        e = el('span.link', el('span.k-base', keys()), lit, hot),
        m = move(e, { s: 1 }),
        l = move(lit, { o: 0 }),
        h = move(hot, { o: 0 })
      let was = ''
      return {
        e,
        set(now: string) {
          if (now === was) return
          if (now === 'landed' && was) m.kick({ s: 2.4 }, HIT)
          was = now
          e.dataset.now = now
          l.to({ o: now === 'next' ? 1 : 0 }, SNAP)
          h.to({ o: now === 'landed' ? 1 : 0 }, SNAP)
        },
      }
    }
    function drill(d: DrillProgress | null) {
      progress = d
      p.look()
      if (!d) return
      const keys = labels(0, d.device),
        title = `Combo ${d.index + 1}` + (d.of ? ` of ${d.of}` : '')
      rows.set([d.who, d.index, d.of, d.face, JSON.stringify(keys)].join(), () => {
        const say = words('dt', title),
          links = combos(d.who)[d.index].map((k) => step(() => signs(k, keys, d.face)))
        say.box.setAttribute('role', 'status')
        row = {
          say,
          links,
          box: el(
            'span.route_',
            say.box,
            el(
              'span.links',
              links.map((l) => l.e),
            ),
          ),
        }
        return row.box
      })
      row.say.set(d.note || title)
      row.box.dataset.result = d.won ? 'done' : d.note ? 'lost' : ''
      row.links.forEach((l, i) => l.set(i < d.at ? 'landed' : i === d.at ? 'next' : 'waiting'))
    }
    const p = {
      drill,
      on: false,
      full: false,
      look() {
        const c = !!progress && !open() && p.on
        mc.to({ y: c ? 0 : -10, o: c ? 1 : 0 }, c ? SOFT : SNAP)
        const v = p.on && p.full && config.numbers && !open()
        m.to({ y: v ? 0 : 20, o: v ? 1 : 0 }, v ? SOFT : SNAP)
      },
      show(on: boolean) {
        p.on = on
        p.full &&= on
        p.look()
      },
      set(o: TrainingFrame) {
        p.full = true
        const d = { ...o },
          text = d.name || (d.id && titled(d.who, d.id))
        if (text) name.set(plain(text))
        const { line, good } = verdict(d, d.foe)
        told.set(line, () => el('span.' + (good ? 'safe' : 'risky'), line))
        if (d.recover === undefined && d.total != null && d.start != null)
          d.recover = Math.max(0, d.total - d.start + 1 - (d.active || 0))
        for (const c of cells) {
          const value = d[c.k]
          if (value === undefined) continue
          c.v.set(
            value === null
              ? '·'
              : (c.k === 'hit' || c.k === 'block') && value > 0
                ? '+' + value
                : String(value).replace('-', '−'),
          )
        }
        p.look()
      },
    }
    return p
  })()

  return { finish, panel }
}
