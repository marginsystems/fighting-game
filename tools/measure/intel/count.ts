import type { unseen } from '../../../src/view/unseen.ts'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { parseOptions } from '../../options.ts'
import { installCensus, type Shader, type Draw } from './census.ts'
import { isRecord, finite } from '../../../src/data.ts'
import type { Object3D } from 'three'
interface Sample {
  size: [number, number]
  now: Draw[]
  best: Draw[]
}
interface Code {
  wide: number
  inst: number
  cycles: number
  spills: number
  fills: number
  reads: number
}
interface Pair {
  fs: Code[]
  vs: Code[]
}
type Cost = Record<string, number>
type Bill = Record<string, Cost>
interface Place {
  passes: Bill
  parts: Bill
}
interface Previous {
  programs: { count: number; characters: number }
  places: Record<string, Place>
}
function billOf(v: unknown): v is Bill {
  return isRecord(v) && Object.values(v).every((b) => isRecord(b) && Object.values(b).every(finite))
}
function previous(file: string): Previous {
  const v: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (
    !isRecord(v) ||
    !isRecord(v.programs) ||
    !finite(v.programs.count) ||
    !finite(v.programs.characters) ||
    !isRecord(v.places)
  )
    throw new Error('Invalid measurement in ' + file)
  const places: Record<string, Place> = {}
  for (const [name, p] of Object.entries(v.places)) {
    if (!isRecord(p) || !billOf(p.passes) || !billOf(p.parts))
      throw new Error('Invalid bill for ' + name + ' in ' + file)
    places[name] = { passes: p.passes, parts: p.parts }
  }
  return { programs: { count: v.programs.count, characters: v.programs.characters }, places }
}
import { join } from 'node:path'

const opt = {
    at: 'middle',
    query: 'quality=high',
    size: '1440x810',
    cards: '0x9a49,0x5917',
    rows: '25',
    dir: '/tmp/intel-count',
    port: '5260',
    out: '',
    before: '',
    touch: 0,
  },
  args = process.argv.slice(2)
parseOptions(args, opt)
const cards = opt.cards.split(','),
  NAMES: Record<string, string> = { '0x9a49': 'Iris Xe', '0x5917': 'UHD 620' }
if (!existsSync(join(opt.dir, 'shim.so'))) throw new Error('first: bash tools/measure/intel/build.sh ' + opt.dir)

const places: Record<string, Sample> = {}
async function capture() {
  const server = await createServer({
    cacheDir: `node_modules/.vite-${opt.port}`,
    server: { port: +opt.port, hmr: false, watch: null },
    logLevel: 'error',
    optimizeDeps: { include: ['three'], entries: ['index.html'] },
  })
  try {
    await server.listen()
    const { chromium } = await import('playwright-core'),
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROME || undefined,
        channel: process.env.CHROME ? undefined : 'chromium',
        args: [
          '--mute-audio',
          ...(process.platform === 'linux'
            ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox']
            : []),
        ],
      })
    try {
      const [width, height] = opt.size.split('x').map(Number),
        page = await browser.newPage({ viewport: { width, height }, hasTouch: !!opt.touch, isMobile: !!opt.touch })
      page.on('pageerror', (e) => console.log('[pageerror]', e.message))
      await page.addInitScript(installCensus)
      await page.goto(`http://localhost:${server.config.server.port}/index.html?still&muted&${opt.query}`, {
        timeout: 200000,
      })
      await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 200000, polling: 200 })
      await page.evaluate(() => window.ready)
      await page.evaluate(async (path) => {
        await import(path)
      }, '/dev/speed.ts')
      console.log(`the game stands after ${Math.round(performance.now() / 1000)} s`)
      let warm = existsSync(join(server.config.root, 'src/view/unseen.ts'))
      for (const at of opt.at.split(',')) {
        places[at] = await page.evaluate(
          async ({ at, warm, path }) => {
            const { speed, census, world } = window
            await speed.go(at)
            if (warm) {
              const module: unknown = await import(path)
              const hasUnseen = (value: unknown): value is { unseen: typeof unseen } =>
                !!value && typeof value === 'object' && 'unseen' in value && typeof value.unseen === 'function'
              if (!hasUnseen(module)) throw new Error('Missing unseen()')
              const {
                  gl,
                  scene,
                  post: { optics: o },
                } = world,
                floor: Object3D[] = [],
                target = gl.getRenderTarget()
              scene.traverse((x) => {
                if (x.name.startsWith('static__floor') && x.visible) floor.push(x)
              })
              try {
                for (const x of floor) x.visible = false
                for (let i = 0; i < 45; i++) {
                  gl.setRenderTarget(o.mirror)
                  module.unseen(scene, o.eye, () => gl.render(scene, o.eye))
                }
              } finally {
                for (const x of floor) x.visible = true
                gl.setRenderTarget(target)
              }
            }
            return { size: speed.size(), now: census.take(), best: census.take({ best: true }) }
          },
          { at, warm, path: '/src/view/unseen.ts' },
        )
        warm = false
      }
      return await page.evaluate(() => window.census.shaders())
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}
const shaders = await capture()

const work = mkdtempSync(join(tmpdir(), 'pairs-')),
  used = new Set(Object.values(places).flatMap((p) => p.now.map((d) => d.prog))),
  list = shaders.filter((s) => used.has(s.id)).sort((a, b) => b.frag.length - a.frag.length),
  made: Record<string, Record<string, Pair>> = {},
  bad = new Set<string>()
for (const s of list) {
  writeFileSync(join(work, s.id + '.vert'), s.vert)
  writeFileSync(join(work, s.id + '.frag'), s.frag)
}
const compile = (card: string, some: Shader[]) =>
  new Promise<void>((done, broken) => {
    const c = spawn(
      join(opt.dir, 'compile'),
      some.flatMap((s) => ['.vert', '.frag'].map((e) => join(work, s.id + e))),
      {
        env: {
          ...process.env,
          LD_PRELOAD: join(opt.dir, 'shim.so'),
          INTEL_STUB_GPU_DEVICE_ID: card,
          INTEL_DEBUG: 'fs,vs',
          MESA_SHADER_CACHE_DISABLE: 'true',
        },
      },
    )
    let left = '',
      at: Pair | null = null,
      kind: keyof Pair | null = null,
      said = ''
    c.stderr.on('data', (d: Buffer) => {
      const lines = (left + d.toString('utf8')).split('\n')
      left = lines.pop() ?? ''
      for (const l of lines) {
        let m
        if (/^@@ failed/.test(l)) {
          said = l
          at = null
          console.log(l)
          if ((m = /(\d+)\.(frag|vert)$/.exec(l))) bad.add(m[1])
        } else if ((m = /^@@ .*?(\d+)\.frag/.exec(l))) at = made[card][m[1]] ||= { fs: [], vs: [] }
        else if (/^Native code for/.test(l)) kind = /fragment/.test(l) ? 'fs' : 'vs'
        else if (
          at &&
          kind &&
          (m = /^SIMD(\d+) shader: (\d+) inst.*? (\d+) cycles\. (\d+):(\d+) spills:fills, (\d+) sends/.exec(l))
        )
          at[kind].push({ wide: +m[1], inst: +m[2], cycles: +m[3], spills: +m[4], fills: +m[5], reads: +m[6] })
      }
    })
    c.on('error', broken)
    c.on('close', (code, signal) =>
      code || signal ? broken(new Error(`the compiler for ${card} stopped (${signal || code}) ${said}`)) : done(),
    )
  })
const lanes = Math.max(1, Math.min(6, availableParallelism()))
for (const card of cards) {
  made[card] = {}
  await Promise.all(
    Array.from({ length: lanes }, (_, k) =>
      compile(
        card,
        list.filter((_, i) => i % lanes === k),
      ),
    ),
  )
}
rmSync(work, { recursive: true })
for (const card of cards) {
  const none = list.filter((s) => bad.has(String(s.id)) || !made[card][s.id]?.fs.length)
  if (none.length)
    throw new Error(`no answer from the compiler for ${card}: ${none.map((s) => s.name + ' ' + s.id).join(', ')}`)
}
const pick = (card: string, id: number) =>
  (made[card][id]?.fs || []).reduce<Code | null>(
    (a, b) => (!a || b.cycles / b.wide < a.cycles / a.wide ? b : a),
    null,
  ) || {
    wide: 8,
    inst: 0,
    cycles: 0,
    reads: 0,
  }

const M = (v: number) => (v / 1e6).toFixed(v < 1e8 ? 1 : 0),
  sum = (rows: Cost[]) =>
    rows.reduce<Cost>((a, r) => {
      for (const k in r) a[k] = (a[k] || 0) + r[k]
      return a
    }, {})
const named = (draws: Draw[]) => {
  const n: Record<string, number> = {}
  return draws.map((d) => {
    const k = `${d.pass} | ${d.part} | ${d.prog}`
    n[k] = (n[k] || 0) + 1
    return `${k} | ${n[k]}`
  })
}
const bill = (draws: Draw[], best: Draw[]) => {
  const mine = named(draws),
    other = new Map(named(best).map((k, i) => [k, best[i].run]))
  return draws.map((d, i): [Draw, Cost] => {
    const r: Cost = {
      draws: 1,
      tris: Math.round(d.tris),
      front: d.front,
      seen: d.seen,
      run: d.run,
      least: other.get(mine[i]) ?? d.run,
      reads: d.off ? 0 : d.run * pick(cards[0], d.prog).reads,
    }
    for (const c of cards) {
      const p = pick(c, d.prog)
      r[`inst ${c}`] = d.off ? 0 : (d.run * p.inst) / p.wide
      r[`cycles ${c}`] = d.off ? 0 : (d.run * p.cycles) / p.wide
    }
    return [d, r]
  })
}
const measured: Record<string, Place & Pick<Sample, 'size'>> = {}
const report = {
    size: opt.size,
    query: opt.query,
    programs: { count: shaders.length, characters: shaders.reduce((s, p) => s + p.vert.length + p.frag.length, 0) },
    places: measured,
    made: Object.fromEntries(
      list.map((s) => [s.name + ' ' + s.id, Object.fromEntries(cards.map((c) => [c, pick(c, s.id)]))]),
    ),
  },
  old = opt.before ? previous(opt.before) : null
console.log(
  `${shaders.length} programs, ${(report.programs.characters / 1e6).toFixed(2)} million characters${old ? ` (before: ${old.programs.count}, ${(old.programs.characters / 1e6).toFixed(2)})` : ''}`,
)
for (const [at, { size, now, best }] of Object.entries(places)) {
  const rows = bill(now, best),
    by = (key: (d: Draw) => string): Bill => {
      const g: Record<string, Cost[]> = {}
      for (const [d, r] of rows) (g[key(d)] ||= []).push(r)
      return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, sum(v)]))
    },
    passes = by((d) => d.pass),
    parts = by((d) => `${d.pass} | ${d.part}`)
  report.places[at] = { size, passes, parts }
  passes.all = sum(Object.values(passes))
  console.log(`\n${at}, ${size.join(' x ')}`)
  for (const [title, set, was, n] of [
    ['pass', passes, old?.places[at]?.passes, 99],
    ['part', parts, old?.places[at]?.parts, +opt.rows],
  ] satisfies [string, Bill, Bill | undefined, number][]) {
    console.log(
      `${title.padEnd(40)} draws    tris     seen      run  at best${cards.map((c) => `   inst  cycles on ${NAMES[c] || c}`.padEnd(29)).join('')}${was ? '  cycles before' : ''}`,
    )
    for (const [k, r] of Object.entries(set)
      .sort((a, b) => b[1][`cycles ${cards[0]}`] - a[1][`cycles ${cards[0]}`])
      .slice(0, n))
      console.log(
        `${k.slice(0, 40).padEnd(40)} ${String(r.draws).padStart(5)} ${String(r.tris).padStart(7)} ${String(r.seen).padStart(8)} ${String(r.run).padStart(8)} ${String(r.least).padStart(8)}${cards.map((c) => `${M(r[`inst ${c}`]).padStart(7)} ${M(r[`cycles ${c}`]).padStart(7)}`.padEnd(29)).join('')}${was ? '  ' + cards.map((c) => (was[k] ? M(was[k][`cycles ${c}`]) : '-').padStart(7)).join(' ') : ''}`,
      )
  }
}
if (opt.out) writeFileSync(opt.out, JSON.stringify(report, null, 1))
