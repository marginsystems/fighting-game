type Look = (t: number) => Keyframe
type Words = (Node | string)[]
type Springs = HTMLElement & { run?: Animation }

const at = import.meta.env?.BASE_URL ?? './',
  CSS = `.f-page{position:fixed;inset:0;z-index:9;overflow:hidden;background:#1b1b1c;font:560 16px/1.3 "LR Text",system-ui,sans-serif;color:#f1f0ed;text-shadow:0 1px 3px #000;cursor:default;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.f-scene{position:absolute;inset:0;background:url(${at}first/wide.jpg) center/cover;will-change:transform}
@media(orientation:portrait){.f-scene{background-image:url(${at}first/tall.jpg)}}
.f-scene>*{position:absolute;left:0;top:0;pointer-events:none}
.f-glow{border-radius:50%;background:radial-gradient(closest-side,rgba(255,176,92,.55),rgba(255,138,48,.2) 45%,rgba(255,120,30,0));opacity:0}
.f-scene>i{width:3px;height:3px;margin:-1.5px;background:#ffb765;opacity:0}.f-scene>u{width:16px;height:1.5px;margin:-.75px -8px;background:#ffd08e;opacity:0}.f-scene>u:nth-of-type(3n){background:#fff3dc}.f-scene>u:nth-of-type(3n+1){height:1px;background:#ff9d45}
.f-page>.f-low{position:absolute;left:0;right:0;margin:auto;bottom:calc(8% + env(safe-area-inset-bottom))}
.f-rail{width:clamp(150px,22vw,420px);height:2px;background:rgba(8,8,8,.55)}.f-rail>*{position:absolute;inset:0;will-change:transform}
.f-rail i{transform:scaleX(0);transform-origin:0 0;background:linear-gradient(90deg,#ebe9e5 72%,#ffb968)}
.f-rail u{transform:translateX(-100%)}.f-rail u:after{content:"";position:absolute;right:-22px;top:-8px;width:44px;height:18px;background:radial-gradient(closest-side,rgba(255,226,176,.95),rgba(255,160,70,.45) 30%,rgba(255,140,50,0))}
.f-page>.f-tell{bottom:calc(8% + 1.1em + env(safe-area-inset-bottom));display:grid;align-items:end;max-width:94%;font-size:clamp(13px,7px + 1.3vw,22px)}
.f-tell>div{grid-area:1/1;display:flex;flex-wrap:wrap;justify-content:center;gap:.5em 2em;opacity:0}.f-tell span{display:flex;align-items:center;gap:.28em;white-space:pre-wrap}.f-tell .key{margin:0;background:rgba(10,10,10,.68)}.f-tell b{font-weight:760;margin-right:.5em}
.f-say{display:flex;align-items:center;justify-content:center;gap:14px;opacity:0;visibility:hidden}.f-say b{flex:none;padding:5px 11px;border-radius:2px;background:#ebe9e5;color:#0d0d0c;text-shadow:none;cursor:pointer;outline:none}`,
  POUR = { wide: [1920, 1080, 0.568, 0.486], tall: [1080, 1920, 0.514, 0.503] } as const,
  SHARES = Array.from({ length: 80 }, (_, i) => (i / 79) ** 3),
  HOLD = 4600,
  FADE = 320

const fall = (w: number, t: number) => (1 + w * t) * Math.exp(-w * t),
  some = (from: number, to: number) => from + Math.random() * (to - from)

export const turned = (now: number, pages: number, hold = HOLD, fade = FADE): number => {
  const whole = pages * hold,
    t = ((now % whole) + whole) % whole,
    end = (Math.floor(t / hold) + 1) * hold
  return now - t + (t < end - fade ? end - fade : end)
}
export const FILED = 0.8
export const arrived = (n: number, files: number, from: number, to: number): number =>
  from + (to - from) * Math.min(1, n / Math.max(1, files))
type Eye = Pick<PerformanceObserver, 'observe' | 'disconnect'>
type Eyes = new (see: (list: Pick<PerformanceObserverEntryList, 'getEntries'>) => void) => Eye
export function watchFiles(
  tell: (n: number) => void,
  Eyes: Eyes | undefined = globalThis.PerformanceObserver,
): () => void {
  if (!Eyes) return () => {}
  let n = 0
  const eye = new Eyes((list) => tell((n += list.getEntries().length)))
  eye.observe({ type: 'resource', buffered: true })
  return () => eye.disconnect()
}
export const pageLook = (i: number, pages: number, still: boolean, hold = HOLD, fade = FADE): Keyframe[] => {
  const whole = pages * hold,
    look = (ms: number, opacity: number, y: number): Keyframe => ({
      offset: Math.min(1, (i * hold + ms) / whole),
      opacity,
      transform: `translateY(${still ? 0 : y}px)`,
    })
  return [
    { ...look(0, 0, 9), offset: 0 },
    look(0, 0, 9),
    look(fade, 1, 0),
    look(hold - fade, 1, 0),
    look(hold, 0, -7),
    { ...look(hold, 0, -7), offset: 1 },
  ]
}
export const flight = (x: number, y: number, angle: number, speed: number, life: number, weight: number): Keyframe[] =>
  Array.from({ length: 9 }, (_, i): Keyframe => {
    const t = (i / 8) * life,
      drag = (1 - Math.exp(-2.6 * t)) / 2.6,
      slow = Math.exp(-2.6 * t),
      vx = Math.cos(angle) * speed,
      vy = Math.sin(angle) * speed,
      dx = vx * slow,
      dy = vy * slow + weight * t,
      long = Math.min(2.6, 0.2 + Math.hypot(dx, dy) / 360)
    return {
      offset: i / 8,
      opacity: i === 8 ? 0 : 1 - (i / 8) ** 3,
      transform: `translate(${(x + vx * drag).toFixed(1)}px,${(y + vy * drag + (weight * t * t) / 2).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${long.toFixed(3)})`,
    }
  })

const run = (e: Springs, seconds: number, look: Look, from?: number) => {
  const old = e.run
  e.run = e.animate(
    SHARES.map((s) => ({ offset: s, ...look(s * seconds) })),
    { duration: seconds * 1000, fill: 'forwards' },
  )
  if (from != null) e.run.startTime = from
  old?.cancel()
  return e.run
}
const make = (tag: string, cls: string, to: Element): Springs => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  to.append(e)
  return e
}
let dressed = false
const dress = () => {
  if (!dressed) make('style', '', document.head).textContent = CSS
  dressed = true
}

export function cover(): Promise<void> {
  dress()
  const el = make('div', 'f-page', document.body)
  el.style.opacity = '0'
  make('div', 'f-scene', el)
  make('i', '', make('div', 'f-rail f-low', el))
  return new Promise<void>((over) => {
    run(el, 0.9, (t) => ({ opacity: 1 - fall(8, t) })).onfinish = () => over()
  })
}

function createFire(scene: Springs) {
  const glow = make('div', 'f-glow', scene),
    embers = Array.from({ length: 16 }, () => make('i', '', scene)),
    sparks = Array.from({ length: 42 }, () => make('u', '', scene)),
    place = { x: 0, y: 0, u: 1 }
  let turn = 0
  const rise = (e: Springs, now = false) => {
    const life = some(2.4, 5.2),
      { x, y, u } = place,
      from = x + some(-70, 70) * u,
      high = some(150, 430) * u,
      side = some(-90, 120) * u,
      wave = some(8, 26) * u,
      beat = some(3, 7),
      big = some(0.6, 1.25)
    e.run?.cancel()
    e.run = e.animate(
      Array.from({ length: 13 }, (_, i): Keyframe => {
        const k = i / 12
        return {
          offset: k,
          opacity: k === 0 || k === 1 ? 0 : Math.min(1, k * 7) * (1 - k ** 2) * (i % 2 ? 1 : 0.62),
          transform: `translate(${(from + side * k ** 1.5 + wave * Math.sin(k * beat)).toFixed(1)}px,${(y - high * k ** 0.85).toFixed(1)}px) scale(${(big * (1 - k * 0.5)).toFixed(2)})`,
        }
      }),
      { duration: life * 1000, iterations: Infinity, delay: now ? some(0, 900) : -some(0, life * 1000) },
    )
  }
  const fit = () => {
    const w = scene.clientWidth,
      h = scene.clientHeight,
      [iw, ih, x, y] = h > w ? POUR.tall : POUR.wide,
      k = Math.max(w / iw, h / ih),
      r = 300 * k
    Object.assign(place, { x: w / 2 + (x - 0.5) * iw * k, y: h / 2 + (y - 0.5) * ih * k, u: Math.max(0.5, k) })
    Object.assign(glow.style, { width: `${2 * r}px`, height: `${2 * r}px`, margin: `${-r}px` })
    glow.run?.cancel()
    glow.run = glow.animate(
      Array.from({ length: 15 }, (_, i) => ({
        opacity: i % 14 ? some(0.12, 0.62) : 0.3,
        transform: `translate(${place.x}px,${place.y}px) scale(${some(0.92, 1.06).toFixed(3)})`,
      })),
      { duration: 2900, iterations: Infinity, easing: 'linear' },
    )
    for (const e of embers) rise(e)
  }
  const strike = (x: number, y: number, n = 14) => {
    const u = Math.max(0.7, place.u)
    for (let i = 0; i < n; i++) {
      const e = sparks[turn++ % sparks.length],
        life = some(0.28, 0.85)
      e.run?.cancel()
      e.run = e.animate(flight(x, y, some(-Math.PI, 0.25), some(0.5, 1) ** 2 * 1150 * u, life, 1500 * u), {
        duration: life * 1000,
      })
    }
    scene.run?.cancel()
    scene.run = scene.animate(
      [0, 0.03, 0.08, 0.15, 0.25, 0.4].map((t) => ({
        offset: t / 0.4,
        transformOrigin: `${x}px ${y}px`,
        transform: `scale(${(1 + 0.012 * Math.exp(-11 * t) * Math.max(0, Math.cos(26 * t))).toFixed(5)})`,
      })),
      { duration: 400 },
    )
  }
  fit()
  return { fit, strike, place }
}

export interface First {
  at(share: number): void
  count(options: { files: number; to: number }): void
  tell(pages: Words[][]): void
  fail(text: string, again?: () => void): void
  done(begin?: () => void): Promise<void>
}
export function createFirst(given?: HTMLElement | null): First {
  const el: Springs = given || make('div', '', document.body)
  el.classList.add('f-page')
  dress()
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
    scene = make('div', 'f-scene', el),
    fire = calm ? null : createFire(scene),
    rail = make('div', 'f-rail f-low', el),
    line = make('i', '', rail),
    tip = make('u', '', rail),
    told = make('div', 'f-tell f-low', el),
    word = make('div', 'f-say f-low', el)
  rail.setAttribute('role', 'progressbar')
  rail.setAttribute('aria-label', 'Loading')
  word.setAttribute('role', 'alert')
  let goal = 0,
    since = 0,
    place = (_: number) => 0,
    due = false,
    end = false,
    bad = false,
    pages: Animation[] = [],
    rest: () => void = () => {}
  const go = () => {
    due = false
    const now = Number(document.timeline.currentTime ?? 0),
      t = (now - since) / 1000,
      w = end ? 13 : 5,
      x = place(t),
      v = Math.max(0, (place(t + 0.001) - x) * 1000),
      to = Math.min(1, Math.max(goal, x + v / w)),
      more = end || calm ? 0 : (1 - to) * 0.6,
      a = x - to,
      b = v - more / 12 + w * a
    place = (s) => Math.min(1, to + (a + b * s) * Math.exp(-w * s) + (more * s) / (12 + s))
    since = now
    run(tip, 90, (s) => ({ transform: `translateX(${((place(s) - 1) * 100).toFixed(3)}%)` }), now)
    run(line, 90, (s) => ({ transform: `scaleX(${place(s).toFixed(5)})` }), now).onfinish = () => end || go()
  }
  const say = (on: boolean) => {
    if (on === bad) return
    bad = on
    word.style.visibility = 'visible'
    for (const [e, to] of [
      [word, on],
      [rail, !on],
      [told, !on],
    ] as const)
      run(e, 0.8, (t) => ({ opacity: to ? 1 - fall(12, t) : fall(12, t) })).onfinish = () => {
        if (!bad) word.style.visibility = ''
      }
  }
  const next = () => {
    if (pages.length < 2) return
    const to = turned(Number(pages[0].currentTime ?? 0), pages.length)
    for (const p of pages) p.currentTime = to
  }
  const touch = (e: PointerEvent) => {
      if (bad || end) return
      fire?.strike(e.clientX, e.clientY)
      next()
    },
    press = (e: KeyboardEvent) => {
      if (bad || end || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      fire?.strike(fire.place.x, fire.place.y, 20)
      next()
    },
    fit = () => fire?.fit()
  el.addEventListener('pointerdown', touch)
  addEventListener('keydown', press)
  addEventListener('resize', fit)
  const first: First = {
    at(share: number) {
      if (end || !(share > goal)) return
      goal = Math.min(1, share)
      rail.setAttribute('aria-valuenow', String(Math.round(goal * 100)))
      if (!due) {
        due = true
        queueMicrotask(go)
      }
    },
    count({ files, to }) {
      rest()
      const from = goal
      rest = watchFiles((n) => first.at(arrived(n, files, from, to)))
    },
    tell(list: Words[][]) {
      const all = list.filter((lines) => lines.length)
      if (end || pages.length || !all.length) return
      pages = all.map((lines, i) => {
        const page = make('div', '', told)
        for (const nodes of lines) make('span', '', page).append(...nodes)
        if (!i) page.setAttribute('role', 'status')
        if (all.length < 2) return run(page, 0.8, (t) => ({ opacity: 1 - fall(8, t) }))
        return page.animate(pageLook(i, all.length, calm), { duration: all.length * HOLD, iterations: Infinity })
      })
    },
    fail(text: string, again?: () => void) {
      word.textContent = ''
      make('span', '', word).textContent = text
      say(true)
      if (!again) return
      const b = make('b', '', word),
        retry = () => {
          say(false)
          again()
        }
      b.textContent = 'Try again'
      b.setAttribute('role', 'button')
      b.tabIndex = 0
      b.onclick = retry
      b.onkeydown = (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault()
          e.stopPropagation()
          retry()
        }
      }
      b.focus()
    },
    done: (begin?: () => void) =>
      new Promise<void>((over) => {
        goal = 1
        end = true
        rest()
        go()
        removeEventListener('keydown', press)
        setTimeout(() => {
          begin?.()
          el.style.pointerEvents = 'none'
          run(el, 2, (t) => ({ opacity: fall(4.2, t) })).onfinish = () => {
            removeEventListener('resize', fit)
            for (const a of el.getAnimations({ subtree: true })) a.cancel()
            el.remove()
            over()
          }
        }, 420)
      }),
  }
  go()
  return first
}
