// @ts-nocheck
import { move, springs, wheels, later, SNAP, SOFT, HIT } from './spring.ts'
import { el, clamp } from './dom.ts'
import { list, turning, words } from './controls.ts'
import { arrow, cap, icon, keyed, keyName, FLAME, SPEAKER, WAVES, CROSS } from './glyphs.ts'
import { basics, combos, endings, moveList, NAME, plain, titled, WHO as ALL } from './facts.ts'
import { fonts } from './fonts.ts'
import { LESSONS } from '../game/lessons.ts'
import { LOGO } from './logo.ts'
import { createMaker } from './maker.ts'
import { DEFAULT_KEYS, keyToShow } from '../game/keys.ts'
import { marker } from './mark.ts'
import { createArenaTabs } from './arenas.ts'
import { ARENAS } from '../stage/choice.ts'

export const defaults = () => ({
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
const AWAY = { f: 9, z: 1 }
const BUTTON = {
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

export function unseen(box, look) {
  const was = box.hidden
  box.hidden = false
  box.style.visibility = 'hidden'
  try {
    return look()
  } finally {
    box.style.visibility = ''
    box.hidden = was
  }
}

export function casting(foundry, place, text, { align = 'mid', px, ...o }, start, set) {
  let slot = null,
    was = null
  const box = () => {
    const u = place.closest('.ui'),
      w = place.offsetWidth,
      h = place.offsetHeight
    let x = 0,
      y = 0
    for (let e = place; e && e !== u; e = e.offsetParent) {
      x += e.offsetLeft
      y += e.offsetTop
    }
    x -= u.clientWidth / 2
    return { l: x, r: x + w, y: u.clientHeight / 2 - y - h / 2, w, h }
  }
  const stand = (p) => {
    const [half, up] = slot.word.inner.map((n) => n / foundry.forge.ratio)
    slot.x = align === 'left' ? p.l + half : align === 'right' ? p.r - half : (p.l + p.r) / 2
    slot.y = block(me.text) ? p.y - p.h / 2 + up : px === 'high' ? p.y : p.y + p.h / 2 - up
  }
  const block = (text) =>
    Array.isArray(text) && text.length < 3 && getComputedStyle(place).getPropertyValue('--block').trim() === '1'
  const form = (p, text) => ({
    dark: 0.35,
    ...o,
    wide: p.w,
    ...(block(text)
      ? { text, px: p.w, lead: 0.06 }
      : { text: Array.isArray(text) ? text.join(' ') : text, px: px === 'high' ? p.h / 0.8 : p.w, lead: undefined }),
  })
  const me = {
    get slot() {
      return slot
    },
    text,
    spec: (text = me.text) => form(box(), text),
    show(from = start, then = set) {
      if (slot || !foundry) return slot
      const p = (was = box())
      slot = foundry.put(form(p, me.text), from)
      stand(p)
      then?.(slot)
      return slot
    },
    size() {
      if (!slot) return
      const p = box()
      if (Math.abs(p.w - was.w) + Math.abs(p.h - was.h) > 1) {
        was = p
        slot.recast(form(p, me.text))
      }
      stand(p)
    },
    hide({ f = 3, x = 0 } = {}) {
      const s = slot
      if (!s) return
      slot = null
      s.v.to({ fade: 0 }, { f, z: 1 })
      if (x) s.v.to({ x }, { f: 2, z: 1 })
      else s.v.to({ slide: 26, open: 4 }, { f: 2.4, z: 1 })
      later(0.6, s.free)
    },
  }
  return me
}

export function createScreens({ root, foundry, nav, act, config, changed, roster: WHO = ALL }) {
  const layer = el('div.screens'),
    front = el('div.screens.front')
  root.append(layer)
  let now = null
  const before = [],
    all = {},
    screens = { all }
  const labels = (player = 0, device = nav.device) =>
    device === 'pad'
      ? config.pad
      : device === 'touch'
        ? config.touch
        : Object.fromEntries(
            ['A', 'B', 'C', 'S', 'T', 'G'].map((k) => [k, keyName(keyToShow(config.keys[player === 1 ? 1 : 0][k]))]),
          )
  const signs = (steps, L, face = 1) =>
    steps
      .flatMap((k) =>
        k === 'G' && !L.G
          ? ['A', '+', 'B']
          : [k === 'fwd' || k === 'back' ? ((k === 'fwd') === face > 0 ? 'right' : 'left') : k],
      )
      .map((k) => (k === '+' || k === 'hold' ? el('span.plus', k) : cap(k, L)))

  function sheet(name, { label, scrim = '' } = {}) {
    const dark = el('i.scrim' + (scrim && '.' + scrim)),
      box = el('section.screen.' + name, { role: 'region', 'aria-label': label, hidden: true }, dark),
      d = move(dark, { o: 0 })
    layer.append(box)
    let turn = 0
    const s = {
      name,
      box,
      dark: d,
      parts: [],
      words: () => [],
      put(e, o = {}) {
        const m = move(e, { x: o.x ?? -26, y: o.y ?? 0, o: 0 })
        s.parts.push({ m, x: o.x ?? -26, y: o.y ?? 0, wait: o.wait || 0 })
        return m
      },
      come(p, after = 0) {
        p.m.set({ x: p.x, y: p.y })
        p.m.to({ x: 0, y: 0, o: 1 }, SOFT, p.wait + after)
      },
      enter(after = 0) {
        turn++
        box.hidden = false
        d.to({ o: 1 }, { f: 1.8, z: 1 })
        for (const p of s.parts) s.come(p, after)
        s.list?.enter((s.wait || 0.06) + after)
        s.came?.()
      },
      leave() {
        const mine = ++turn
        d.to({ o: 0 }, { f: 2.2, z: 1 })
        for (const p of s.parts) p.m.to({ x: p.x * 0.6, y: p.y * 0.6, o: 0 }, AWAY)
        s.list?.leave()
        s.went?.()
        return new Promise((go) =>
          later(0.42, () => {
            if (mine === turn) box.hidden = true
            go()
          }),
        )
      },
      cut() {
        s.leave()
        turn++
        box.hidden = true
        d.set({ o: 0 })
        for (const p of s.parts) p.m.set({ x: p.x, y: p.y, o: 0 })
      },
      on(cmd, info) {
        return s.list ? s.list.on(cmd, info) : true
      },
      size() {
        s.list?.size()
        s.fit?.()
      },
    }
    return s
  }
  const seen = (s) => {
    s.box.style.opacity = ''
    s.box.inert = false
  }
  const open = (s, keep = false) => {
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
  const back = (from) => {
    const s = before.pop()
    if (!s) {
      act('back', { from })
      return
    }
    now.leave()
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
    const p = now.leave()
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
    let best = null
    const cast = casting(
      foundry,
      logo,
      LOGO.text,
      { ...LOGO, dark: 0.7 },
      { fade: 0, scale: 1.16, heat: 1.5, keep: 1.1 },
      (w) => {
        const v = w.v,
          foot = () => {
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
        w.each = (_, dt) => {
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
      fonts().then(() => {
        if (now === s) {
          arenas.size()
          cast.show()
        }
      })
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
    s.on = (cmd, info) => (cmd === 'back' ? true : s.list.on(cmd, info))
    s.fill = (d = {}) => {
      if (d.best !== undefined && d.best !== best) {
        best = d.best
        note.textContent = best ? `Best run ${best}` : ''
        nm.to({ o: best ? 1 : 0 })
      }
    }
    return s
  }

  const lighter = (note) => config.slow && { text: 'Light picture', note, go: () => act('light') }

  const pause = () => {
    const s = sheet('pause', { label: 'Paused' }),
      h = el('h2.big', 'Paused'),
      body = el('div.body')
    s.box.append(el('div.col', h, body))
    s.put(h)
    const key = turning('note'),
      hold = (device) => {
        const by = device === 'pad' ? 'Start' : device === 'touch' ? '' : 'Esc'
        key.set(by, () => by)
      }
    nav.watch(hold)
    s.fill = (d = {}) => {
      if (d.device) nav.use(d.device)
      hold(nav.device)
      s.who = d.who
      const items = [
          { text: 'Resume', go: () => act('resume') },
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
        kind = `${!!d.training} ${!!d.online} ${config.slow}`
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

  const tell = (name) => (value) => {
    config[name] = value
    if (name === 'sound') speaker.set(value)
    act('set', { name, value })
  }
  const paged = (name, label, items) => {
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
      key = (k) => ({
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
      ...[
        ['master', 'Volume'],
        ['music', 'Music'],
        ['effects', 'Effects'],
        ['voices', 'Voices'],
      ].map(([n, text]) => ({ kind: 'slide', text, name: n, value: c[n], change: tell(n) })),
      { kind: 'head', text: 'Picture' },
      {
        kind: 'pick',
        text: 'Picture size',
        name: 'quality',
        value: c.quality,
        options: [['auto', 'Auto'], ['full', 'Full'], ...(coarse() ? [] : [['light', 'Light']])],
        change: (v) => {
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
        : [{ kind: 'switch', text: 'Gamepad rumble', name: 'rumble', value: c.rumble, change: tell('rumble') }]),
      ...(glass()
        ? []
        : [{ kind: 'head', text: 'Keys', cells: ['Player 1', 'Player 2'] }, ...Object.keys(BUTTON).map(key)]),
    ])
    const picture = () => {
      const other = !coarse() && (config.quality === 'light') !== !!config.light,
        row = (name) => s.list.rows.find((r) => r.name === name)
      row('quality').say(other ? 'After a reload' : config.size < 0.995 ? `${Math.round(config.size * 100)} %` : '')
      s.list.unfold('renew', other && config.lasts)
      row('renew').box.querySelector('.note').textContent = before.some((b) => b.name === 'pause')
        ? 'The fight starts again'
        : ''
      row('rate').say(config.ran ? `${config.ran.mean} fps, lowest ${config.ran.low}` : '')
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
      ])
        s.list.value(n, config[n])
      picture()
      for (const b in BUTTON)
        s.list.value(
          'key.' + b,
          config.keys.map((k) => keyToShow(k[b])),
        )
    }
    return s
  }
  const thirdDrill = (who) => (who === 'ranger' ? 'Double jab' : 'Air')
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
      for (const n of ['dummy', 'drill', 'refill', 'meter', 'boxes', 'numbers']) s.list.value(n, config[n])
    }
    return s
  }
  const train = (name) => (value) => {
    config[name] = value
    panel.look()
    act('train', { name, value })
  }

  const moves = () => {
    const s = sheet('moves', { label: 'Moves', scrim: 'wide' }),
      h = words('big', 'Moves'),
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
      page.m = move(page, { x: 0, o: 0 })
      roll.append(page)
      return page
    })
    const cell = (kind, text) => el('span.' + kind, { role: 'cell' }, text),
      row = (kind, name, ...more) =>
        el('div.mv' + kind, { role: 'row' }, el('span.nm', { role: 'rowheader' }, name), ...more),
      keys = (steps, L) => el('span.in', { role: 'cell' }, signs(steps, L))
    const write = () => {
      const L = labels(),
        title = (text) => el('h3.head', text),
        told = ([name, steps, text]) => row('.say', name, keys(steps, L), cell('tx', text))
      const table = ([group, rows]) => [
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
      pages.forEach((page, i) => {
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
          ...table(tables.at(-1)),
        )
      })
    }
    const turn = (w, now) => {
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
        p.setAttribute('aria-hidden', String(k !== i))
      })
      if (!now) bar.look()
    }
    const glide = springs({ y: 0 }, ({ y }) => {
      if (now === s) roll.scrollTop = y
    })
    s.on = (cmd) => {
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
    s.fill = (d = {}) => {
      if (!WHO.includes(d.who)) return
      if (now === s) turn(d.who)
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
      later(0.16, () => now === s && tab[WHO.indexOf(who)].focus({ preventScroll: true }))
    }
    s.fit = () => {
      plate.size()
      bar.look()
    }
    nav.watch(() => now === s && write())
    return s
  }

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
    s.fill = ({ cleared = [], applied = [], resume, passed, ladder, who } = {}) => {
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
      ].filter(Boolean)
      progress.textContent = passed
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
    let cast = null,
      rows = []
    const next = (d = {}) => {
      const kind = `${!!d.online} ${!!d.alone} ${config.slow} ${d.public} ${d.lesson}`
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
            text: d.lesson ? 'Practise ' + LESSONS[d.lesson].name.toLowerCase() : 'Fight school',
            go: () => act('school'),
          },
          !d.online && lighter('Runs smoother'),
          d.online && { text: 'Open world', go: () => act('world') },
          { text: 'Choose fighters', go: () => act('select') },
          { text: 'Leave', go: () => act('title') },
        ],
        onBack: () => act('title'),
      })
      body.replaceChildren(s.list.box)
      if (now === s) s.list.enter()
    }
    s.opponent = (state) => {
      const row = s.list.rows.find((r) => r.name === 'find')
      if (!row) return
      const busy = state === 'search',
        ready = state === 'ready'
      row.l.textContent = busy ? 'Cancel search' : ready ? 'Opponent waiting' : 'Find opponent'
      const note = row.box.querySelector('.note')
      note.textContent = busy ? 'Searching…' : ready ? 'Join' : 'Online'
      row.box.classList.toggle('waiting', ready)
      s.list.size()
    }
    next()
    s.wait = 0.5
    s.fill = (d = {}) => {
      s.box.classList.toggle('solo', d.lesson !== undefined)
      next(d)
      const right = d.at != null && d.at < 0.42
      s.box.classList.toggle('right', right)
      s.list.side = right ? -1 : 1
      for (const p of s.parts) p.x = Math.abs(p.x) * (right ? 1 : -1)
      const who = d.who || d.winner,
        text = d.title || (who ? `${NAME(who)} wins` : 'Draw')
      name.setAttribute('aria-label', text)
      rows = []
      if (s.text !== text.toUpperCase()) {
        cast?.hide({ f: 9 })
        cast = null
        s.text = text.toUpperCase()
      }
      sub.set(
        d.line ||
          (d.streak > 1
            ? `${d.streak} in a row` + (d.best > d.streak ? `, best ${d.best}` : '')
            : d.streak
              ? d.best > 1
                ? `Best run ${d.best}`
                : 'First win'
              : d.rounds
                ? `Rounds ${d.rounds.join(' to ')}`
                : ''),
      )
      const best = d.winnerSide ?? (d.names || WHO.map(NAME)).indexOf(who && NAME(who)),
        won = (i) => (best < 0 || best === i ? '.won' : '')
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
          const cell = (v, i) => {
            const e = el('span.n' + won(i), { role: 'cell', 'aria-label': String(v) })
            if (typeof v === 'number') {
              const w = wheels(e, 5, { how: { f: 1.7, z: 1 }, align: 'right' })
              w.goal = v
              w.set(0, true)
              rows.push(w)
            } else e.textContent = v
            return e
          }
          return el('div.tr', { role: 'row' }, el('span', { role: 'rowheader' }, label), cell(a, 0), cell(b, 1))
        }),
      )
      s.box.classList.toggle('told', !!d.tip)
      tip.replaceChildren(...(d.tip ? [el('p.do', keyed(d.tip.text)), el('p.why', d.tip.why)] : []))
      s.parts = s.parts.slice(0, 2)
      ;[...table.children].forEach((e, i) => s.put(e, { x: right ? 26 : -26, wait: (d.tip ? 0.37 : 0.32) + i * 0.03 }))
      if (d.next) {
        const [row] = s.list.rows
        row.box.querySelector('.label').textContent = d.next
        row.box.querySelector('.note').textContent = d.note || ''
      }
      if (now === s) {
        for (const p of s.parts.slice(2)) s.come(p, -0.32)
        s.came()
      }
    }
    const room = () => {
      const h = sub.now.offsetHeight
      if (h) sub.box.style.height = h + 'px'
    }
    s.say = (text) => {
      if (now !== s) return
      sub.set(text)
      room()
    }
    const lines = (text) => text.split(/ (?=WINS$)/)
    s.came = () =>
      fonts().then(() => {
        if (now !== s) return
        room()
        cast ||= casting(foundry, name, lines(s.text), { px: 'high', align: 'left' }, { heat: 1.4, pour: 0 }, (w) => {
          w.v.to({ pour: 1 }, { f: 1.2, z: 1 })
          w.v.to({ heat: 0 }, { f: 0.7, z: 1 }, 0.35)
          w.v.to({ sweep: 1.8 }, { f: 0.5, z: 1 }, 0.7)
          later(0.1, () => w.spark(50, 0.7))
        })
        cast.show()
        for (const w of rows) {
          w.size()
          w.set(w.goal)
        }
      })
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
    let cards = [],
      duration = 0
    return {
      show(items, { face = 1, player = 0, device, time: last = 0, restore = false, teach = false } = {}) {
        if (!items?.length) {
          m.to({ y: 20, o: 0 }, SNAP)
          cards.forEach((c) => (c.e.style.pointerEvents = 'none'))
          return Promise.resolve()
        }
        box.classList.remove('picked', 'urgent')
        if (!restore) duration = last
        seconds.textContent = last.toFixed(1) + 's'
        how.hidden = !teach
        how.textContent = teach ? HOW[device] || HOW.keys : ''
        for (const part of [mt, mh]) part.set({ o: 1 })
        cards = items.map((f, i) => {
          const steps = signs(f.keys || f.input || [], labels(player, device), face),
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
      remaining(fraction) {
        const left = duration * clamp(fraction)
        const text = (Math.ceil(left * 10) / 10).toFixed(1) + 's'
        if (seconds.textContent !== text) seconds.textContent = text
        box.classList.toggle('urgent', left <= 1.5)
        t.set({ sx: clamp(fraction) })
      },
      step(id, n, done) {
        for (const c of cards) {
          const mine = c.id === id,
            active = mine && n > 0
          c.e.classList.toggle('active', active)
          c.e.classList.toggle('other', !mine && n > 0)
          c.lit.forEach((h, i) => {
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
    const cells = [
        ['start', 'Start'],
        ['active', 'Active'],
        ['recover', 'Recover'],
        ['damage', 'Damage'],
        ['hit', 'On hit'],
        ['block', 'On block'],
      ].map(([k, text]) => {
        const v = words('v', '·')
        return { k, v, e: el('div.c.c-' + k, v.box, el('span.t', text)) }
      }),
      name = words('nm', ''),
      box = el(
        'div.numbers',
        { 'aria-hidden': 'true' },
        name.box,
        cells.map((c) => c.e),
      ),
      m = move(box, { y: 20, o: 0 })
    layer.append(box)
    const rows = turning('steps'),
      cue = el('div.drill', rows.box),
      mc = move(cue, { y: -10, o: 0 })
    layer.append(cue)
    let progress, row
    const step = (keys) => {
      const lit = el('span.k-lit', { 'aria-hidden': 'true' }, keys()),
        hot = el('span.k-done', { 'aria-hidden': 'true' }, keys()),
        e = el('span.link', el('span.k-base', keys()), lit, hot),
        m = move(e, { s: 1 }),
        l = move(lit, { o: 0 }),
        h = move(hot, { o: 0 })
      let was = ''
      return {
        e,
        set(now) {
          if (now === was) return
          if (now === 'landed' && was) m.kick({ s: 2.4 }, HIT)
          was = now
          e.dataset.now = now
          l.to({ o: now === 'next' ? 1 : 0 }, SNAP)
          h.to({ o: now === 'landed' ? 1 : 0 }, SNAP)
        },
      }
    }
    function drill(d) {
      progress = d
      p.look()
      if (!d) return
      const keys = labels(0, d.device),
        title = d.of ? `Combo ${d.index + 1} of ${d.of}` : ['Sweep', 'Chain', thirdDrill(d.who)][d.index]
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
        const c = !!progress && !now && p.on
        mc.to({ y: c ? 0 : -10, o: c ? 1 : 0 }, c ? SOFT : SNAP)
        const v = p.on && p.full && config.numbers && !now
        m.to({ y: v ? 0 : 20, o: v ? 1 : 0 }, v ? SOFT : SNAP)
      },
      show(on) {
        p.on = on
        p.full &&= on
        p.look()
      },
      set(o) {
        p.full = true
        const d = { ...o },
          text = d.name || (d.id && titled(d.who, d.id))
        if (text) name.set(plain(text))
        if (d.recover === undefined && d.total != null) d.recover = Math.max(0, d.total - d.start + 1 - (d.active || 0))
        for (const c of cells)
          if (d[c.k] !== undefined)
            c.v.set(
              d[c.k] == null
                ? '·'
                : (c.k === 'hit' || c.k === 'block') && d[c.k] > 0
                  ? '+' + d[c.k]
                  : String(d[c.k]).replace('-', '−'),
            )
        p.look()
      },
    }
    return p
  })()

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
        screens.all.settings?.list.value('sound', on)
        act('set', { name: 'sound', value: on })
      },
      p = {
        box,
        flip,
        get on() {
          return on
        },
        set(v) {
          v = !!v
          if (v === on) return
          on = v
          box.setAttribute('aria-checked', String(v))
          w.to({ o: v ? 1 : 0 })
          x.to({ o: v ? 0 : 1 })
          say.set(v ? 'Sound on' : 'Sound off')
          box.classList.toggle('on', v)
        },
        show(v) {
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
      show(name) {
        p.on = BACK.includes(name)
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

  function scrollbar(roll) {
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
        Math.max(...[...roll.children].map((c) => c.offsetTop + c.offsetHeight)) - roll.offsetTop >
        roll.clientHeight + 2
      roll.classList.toggle('more', more)
      if (more) roll.scrollTop = y
      go()
    }
    roll.addEventListener('scroll', go, { passive: true })
    return { box, look }
  }

  const make = { title, pause, settings, options, moves, result, school }
  for (const n in make) screens[n] = () => (all[n] ||= make[n]())
  screens.settings = () => {
    const s = all.settings
    if (s && s !== now && s.glass !== glass()) {
      s.box.remove()
      delete all.settings
    }
    return (all.settings ||= settings())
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
      for (const n in all) if (all[n] === now) all[n].size()
      now?.size?.()
    },
    show(name, data, keep) {
      const s = screens[name]()
      s.fill?.(data || {})
      if (now !== s) open(s, keep)
    },
    words: (more = []) => [...Object.values(all), ...more].map((s) => () => unseen(s.box, s.words)),
    async rehearse(picture, more = []) {
      for (const get of [...Object.keys(make).map((n) => screens[n]), ...more.map((s) => () => s)]) {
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
      for (const n of ['settings', 'options']) all[n]?.fill()
      speaker.set(config.sound)
    },
  }
}
