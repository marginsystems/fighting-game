import { isMesh } from '../src/geometry.ts'
import { InstancedBufferGeometry, InstancedMesh, Material, type Object3D, type WebGLRenderer } from 'three'
import { isRecord, finite } from '../src/data.ts'
import { uniforms } from '../src/uniforms.ts'
type Query = [string, WebGLQuery]
type Draws = Record<string, [calls: number, triangles: number]>
type Target = Parameters<WebGLRenderer['setRenderTarget']>[0]
interface Shader {
  program: WebGLProgram
  vertexShader: WebGLShader
  fragmentShader: WebGLShader
}
function isShader(v: unknown): v is Shader {
  return (
    isRecord(v) &&
    v.program instanceof WebGLProgram &&
    v.vertexShader instanceof WebGLShader &&
    v.fragmentShader instanceof WebGLShader
  )
}
const { game, world } = window
import { IN } from '../src/sim/limits.ts'
import { createAI } from '../src/game/ai.ts'

const gl = world.gl,
  context = gl.getContext()
if (!(context instanceof WebGL2RenderingContext)) throw new Error('Need WebGL 2')
const c = context
const ext: unknown = c.getExtension('EXT_disjoint_timer_query_webgl2')
const timer =
    isRecord(ext) && finite(ext.TIME_ELAPSED_EXT) && finite(ext.GPU_DISJOINT_EXT)
      ? { TIME_ELAPSED_EXT: ext.TIME_ELAPSED_EXT, GPU_DISJOINT_EXT: ext.GPU_DISJOINT_EXT }
      : null,
  wait = (ms: number) => new Promise<void>((go) => setTimeout(go, ms)),
  mid = (a: number[], k = 0.5) => {
    if (!a.length) return 0
    const s = [...a].sort((x, y) => x - y)
    return s[Math.min(s.length - 1, Math.floor(s.length * k))]
  },
  r2 = (v: number) => Math.round(v * 100) / 100
const SPOTS: Record<string, [number, number]> = {
  left: [-3.6, -2.5],
  middle: [-0.55, 0.55],
  right: [2.5, 3.6],
  close: [-0.3, 0.3],
}

const nameOf = (t: Target) => {
  const p = world.post,
    o = p.optics
  if (!t) return p.grow ? 'enlarge' : 'edges'
  if (t === o.main) return 'main'
  if (t === o.mirror) return 'mirror'
  if (t === p.a || t === p.b) return t === p.a ? 'creases' : 'creases+lens'
  if (t === p.half) return 'lens'
  if (t === p.mid) return 'join'
  if (t === p.ldr) return 'last step'
  if (t === p.out) return 'edges'
  if (t === p.bend) return 'warp'
  if (p.levels.some((level) => level === t)) return 'glow'
  if (p.motion && (t === p.motion.map || p.motion.tiles.some((tile) => tile === t))) return 'motion'
  if (t === world.stage.lights.key.shadow.map) return 'shadow of the key'
  if (t.depthTexture && t.width === t.height * 3) return 'shadows of the fighters'
  return `other ${t.width}x${t.height}`
}
const partOf = (o: Object3D) => {
  if (isMesh(o) && o.geometry?.type === 'PlaneGeometry' && !o.name) return 'full picture'
  const list = []
  for (let p: Object3D | null = o; p; p = p.parent) list.push(p.name || '')
  const all = list.join('/')
  for (const h of world.cast)
    for (let p: Object3D | null = o; p; p = p.parent)
      if (p === h.body.group || ('shade' in h.body && p === h.body.shade)) {
        const u: unknown = isMesh(o) && o.material instanceof Material ? o.material.userData.u : null
        return `fighter ${o.name || 'part'}${uniforms(u) && u.uHair ? ' (hair)' : ''}`
      }
  for (let p: Object3D | null = o; p; p = p.parent) if (p === world.fx.group) return `effects ${o.name}`
  const m = /(?:^|\/)([a-z0-9_]+)__([a-z0-9]+)/i.exec(all)
  if (m) return `place ${m[2]}`
  return `stage ${list.find(Boolean) || o.type}`
}

let open: WebGLQuery | null = null,
  log: Query[] | null = null,
  label = ''
const end = () => {
    if (open && timer) {
      c.endQuery(timer.TIME_ELAPSED_EXT)
      open = null
    }
  },
  begin = (n: string) => {
    if (!timer || !log) return
    if (open && label === n) return
    end()
    label = n
    const q = c.createQuery()
    if (!q) throw new Error('Could not start GPU timer')
    c.beginQuery(timer.TIME_ELAPSED_EXT, q)
    open = q
    log.push([n, q])
  }
const target = gl.setRenderTarget.bind(gl),
  draw = gl.renderBufferDirect.bind(gl)
let pass = '',
  parts = false,
  calls: Draws | null = null
gl.setRenderTarget = (t, ...a) => {
  pass = nameOf(t)
  if (!parts) begin(pass)
  else begin(`${pass} | clear and resolve`)
  target(t, ...a)
}
gl.renderBufferDirect = (cam, scene, g, m, o, group) => {
  if (calls) {
    const k = (calls[parts ? `${pass} | ${partOf(o)}` : pass] ||= [0, 0]),
      n = (g.drawRange.count === Infinity ? (g.index || g.attributes.position)?.count || 0 : g.drawRange.count) / 3
    k[0]++
    k[1] +=
      n *
      (g instanceof InstancedBufferGeometry && g.instanceCount !== Infinity
        ? g.instanceCount
        : o instanceof InstancedMesh
          ? o.count
          : 1)
  }
  if (parts) begin(`${pass} | ${partOf(o)}`)
  draw(cam, scene, g, m, o, group)
  if (parts) begin(`${pass} | clear and resolve`)
}
async function read(list: Query[]) {
  const out: [string, number][] = []
  for (const [n, q] of list) {
    for (let i = 0; i < 400 && !c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE); i++) await wait(5)
    if (!c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE)) throw new Error('GPU timer timed out for ' + n)
    const result: unknown = c.getQueryParameter(q, c.QUERY_RESULT)
    if (!finite(result)) throw new Error('No GPU time for ' + n)
    out.push([n, result / 1e6])
  }
  return out
}

const speed = {
  timer: !!timer,
  card: (() => {
    const e = c.getExtension('WEBGL_debug_renderer_info')
    return e ? String(c.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''
  })(),
  size: (): [number, number] => [world.post.w, world.post.h],
  async go(place: string): Promise<void> {
    game.cinema.stop(0)
    if (place.includes('@')) {
      await import('./scene_check.ts')
      const [scene, t] = place.split('@'),
        real = world.render
      await window.check.begin({ scene })
      try {
        world.render = () => {}
        for (let i = 0; i < 900; i++) {
          game.tick(1 / 60)
          const s = game.cinema.now()
          if (s && s.t >= +t) break
          if (i === 0) game.tap(0, IN.T)
        }
      } finally {
        world.render = real
      }
      game.tick(1 / 60)
      return
    }
    game.begin({ who: ['sable', 'mako'], rules: { rounds: 1e9 } })
    const m = game.match,
      x = SPOTS[place] || SPOTS.middle,
      real = world.render
    m.start(1)
    m.fight()
    m.f.forEach((f, i) => {
      f.x = f.prevX = x[i]
      f.face = i ? -1 : 1
    })
    world.reset(m)
    try {
      world.render = () => {}
      for (let i = 0; i < 40; i++) game.tick(1 / 60)
      if (place === 'blow') {
        game.tap(0, IN.X | IN.R)
        for (let i = 0; i < 60 && m.stop <= 3; i++) game.tick(1 / 60)
      }
    } finally {
      world.render = real
    }
    game.tick(1 / 60)
  },
  async passes(place = 'middle', n = 30, by = false) {
    await this.go(place)
    for (let i = 0; i < 4; i++) world.render()
    await wait(120)
    const sums: Record<string, number[]> = {},
      all = [],
      cpu = []
    parts = by
    let count: Draws = {}
    try {
      for (let i = 0; i < n; i++) {
        log = timer ? [] : null
        calls = {}
        for (const h of world.cast) if ('lamps' in h.body) h.body.lamps.ready(h.body)
        const t = performance.now()
        world.render()
        cpu.push(performance.now() - t)
        end()
        const list = log || []
        log = null
        count = calls
        calls = null
        const one: Record<string, number> = {}
        let got: [string, number][]
        try {
          got = await read(list)
        } finally {
          for (const [, q] of list) c.deleteQuery(q)
        }
        for (const [k, v] of got) one[k] = (one[k] || 0) + v
        let sum = 0
        for (const k in one) {
          ;(sums[k] ||= []).push(one[k])
          sum += one[k]
        }
        all.push(sum)
      }
    } finally {
      end()
      if (log) for (const [, q] of log) c.deleteQuery(q)
      parts = false
      log = null
      calls = null
    }
    const out = Object.fromEntries(
      Object.entries(sums)
        .map(([k, v]): [string, number] => [k, r2(mid(v))])
        .sort((a, b) => b[1] - a[1]),
    )
    return {
      place,
      size: this.size(),
      gpu: r2(mid(all)),
      cpu: r2(mid(cpu)),
      passes: out,
      draws: Object.fromEntries(Object.entries(count).map(([k, v]) => [k, [v[0], Math.round(v[1])]])),
      disjoint: timer ? Boolean(c.getParameter(timer.GPU_DISJOINT_EXT)) : null,
    }
  },
  async shaders(place: string) {
    await this.go(place)
    const seen = new Map<Shader, string>(),
      saved = Object.getOwnPropertyDescriptor(gl, 'renderBufferDirect'),
      real = gl.renderBufferDirect.bind(gl)
    gl.renderBufferDirect = (cam, scene, g, m, o, group) => {
      real(cam, scene, g, m, o, group)
      const props = gl.properties.get(m),
        p = isRecord(props) ? props.currentProgram : null
      if (isShader(p) && !seen.has(p)) seen.set(p, `${pass}__${partOf(o)}`)
    }
    try {
      world.render()
    } finally {
      if (saved) Object.defineProperty(gl, 'renderBufferDirect', saved)
      else Reflect.deleteProperty(gl, 'renderBufferDirect')
    }
    return [...seen].map(([p, name]) => ({
      name: name.replace(/[^a-z0-9_]+/gi, '-'),
      vert: c.getShaderSource(p.vertexShader) ?? '',
      frag: c.getShaderSource(p.fragmentShader) ?? '',
      log: (c.getProgramInfoLog(p.program) || '').trim(),
      card: c.getExtension('WEBGL_debug_shaders')?.getTranslatedShaderSource(p.fragmentShader) || '',
    }))
  },
  parts(place: string, n = 12) {
    return this.passes(place, n, true)
  },
  async script(steps = 900) {
    game.cinema.stop(0)
    game.begin({
      who: ['sable', 'mako'],
      hands: [createAI({ level: 6, seed: 5 }), createAI({ level: 6, seed: 9 })],
      rules: { rounds: 1e9 },
    })
    const m = game.match,
      real = world.render,
      up = [],
      dr = []
    let spent = 0
    m.start(1)
    m.fight()
    try {
      world.render = () => {
        const t = performance.now()
        real.call(world)
        spent += performance.now() - t
      }
      for (let i = 0; i < steps; i++) {
        spent = 0
        const t = performance.now()
        game.tick(1 / 60)
        up.push(performance.now() - t - spent)
        dr.push(spent)
        if (i % 30 === 29) {
          c.finish()
          await wait(0)
        }
      }
    } finally {
      world.render = real
    }
    const say = (a: number[]) => ({ mid: r2(mid(a)), p95: r2(mid(a, 0.95)), most: r2(Math.max(...a)) })
    return { steps, update: say(up), draw: say(dr) }
  },
  async play(seconds = 30, seed = 5) {
    game.cinema.stop(0)
    const hands = [createAI({ level: 7, seed }), createAI({ level: 7, seed: seed + 4 })]
    game.begin({ who: ['sable', 'mako'], hands, rules: { rounds: 1e9 } })
    const m = game.match
    m.start(1)
    m.fight()
    const gaps: number[] = [],
      late: [number, number, string, string][] = [],
      t0 = performance.now()
    let last = t0,
      n = 0
    await new Promise<void>((done) => {
      const loop = (t: number) => {
        const d = t - last
        last = t
        if (n++ > 20) {
          gaps.push(d)
          if (d > 25)
            late.push([
              Math.round(t - t0),
              Math.round(d),
              m.f.map((f) => f.state + (f.move ? ':' + f.move : '')).join(' '),
              game.cinema.now()?.id || '',
            ])
        }
        for (const f of m.f) {
          f.hp = Math.max(f.hp, (f.max || 100) * 0.5)
          f.meter = Math.max(f.meter, 3)
        }
        if (t - t0 > seconds * 1000) return done()
        game.tick(Math.min(0.05, Math.max(0.0001, d / 1000)))
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    })
    const sum = gaps.reduce((a, b) => a + b, 0)
    return {
      pictures: gaps.length,
      fps: r2((1000 * gaps.length) / sum),
      mid: r2(mid(gaps)),
      p95: r2(mid(gaps, 0.95)),
      p99: r2(mid(gaps, 0.99)),
      most: r2(Math.max(...gaps)),
      over25: late.length,
      late: late.sort((a, b) => b[1] - a[1]).slice(0, 12),
      size: this.size(),
    }
  },
}
declare global {
  interface Window {
    speed: typeof speed
  }
}
window.speed = speed
