import { openCapture } from './capture.ts'
import { dice } from '../src/math.ts'
import { parseOptions } from './options.ts'
import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

const args = process.argv.slice(2),
  [from, out] = args,
  opt = {
    size: '1920x1080',
    scale: 1,
    seconds: 60,
    quality: '',
    touch: 0,
    vsync: 0,
    profile: 0,
    port: 5263,
    late: 25,
    query: '',
    picture: 'auto',
    seed: 0,
  }
parseOptions(args.slice(2), opt)
const TYPE: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.glb': 'model/gltf-binary',
    '.woff2': 'font/woff2',
    '.ogg': 'audio/ogg',
    '.mp3': 'audio/mpeg',
    '.svg': 'image/svg+xml',
  },
  root = resolve(from)
mkdirSync(out, { recursive: true })
const fileOf = (url = '') => {
  try {
    const f = join(root, decodeURIComponent(new URL(url, 'http://x').pathname))
    return f.startsWith(root + sep) && existsSync(f) && statSync(f).isFile() ? f : null
  } catch {
    return null
  }
}
const server = createServer((q, a) => {
  const f = fileOf(q.url)
  if (!f) {
    a.statusCode = 404
    return a.end()
  }
  a.setHeader('content-type', TYPE[extname(f)] || 'application/octet-stream')
  createReadStream(f).pipe(a)
})
await new Promise<void>((go, fail) => server.once('error', fail).listen(opt.port, 'localhost', go))
try {
  const [w, h] = opt.size.split('x').map(Number),
    browser = await openCapture(opt)
  try {
    const page = await browser.newPage({
        viewport: { width: w, height: h },
        deviceScaleFactor: opt.scale,
        hasTouch: !!opt.touch,
        isMobile: !!opt.touch,
      }),
      errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 300))
    })
    if (opt.seed) await page.addInitScript({ content: `Math.random=(${dice.toString()})(${opt.seed})` })
    if (opt.picture !== 'auto')
      await page.addInitScript(
        (v) => localStorage.setItem('last-rites', JSON.stringify({ v: 1, settings: { quality: v } })),
        opt.picture,
      )
    const t0 = Date.now()
    await page.goto(
      `http://localhost:${opt.port}/index.html?muted&demo${opt.quality ? '&quality=' + opt.quality : ''}${opt.query}`,
      { timeout: 300000 },
    )
    await page.waitForFunction(
      () =>
        window.game?.current &&
        window.game.current.phase !== 'off' &&
        performance.getEntriesByName('start: done').length,
      null,
      { timeout: 400000, polling: 100 },
    )
    const start = (Date.now() - t0) / 1000
    const cdp = opt.profile ? await page.context().newCDPSession(page) : null
    if (cdp) {
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
      await cdp.send('Profiler.start')
    }
    const measured = await page.evaluate(
      async ([seconds, limit]) => {
        interface Slow {
          at: number
          ms: number
          page: number
          phase?: string
          scene: string
          f?: string
        }
        const { game, world } = window,
          gaps: number[] = [],
          cpu: number[] = [],
          late: Slow[] = [],
          sizes = new Set<string>(),
          scenes: Record<string, number> = {},
          t0 = performance.now(),
          tick = game.tick.bind(game)
        let last = 0,
          spent = 0
        game.tick = (x) => {
          const t = performance.now()
          tick(x)
          spent = performance.now() - t
        }
        await new Promise<void>((done) => {
          const loop = (t: number) => {
            if (last) {
              const d = t - last
              gaps.push(d)
              cpu.push(spent)
              const s = game.cinema.now?.()
              if (s) scenes[s.id] = Math.round(Math.max(scenes[s.id] || 0, s.t))
              if (d > limit)
                late.push({
                  at: Math.round(t - t0),
                  ms: Math.round(d),
                  page: Math.round(spent),
                  phase: game.current?.phase,
                  scene: s ? `${s.id}@${Math.round(s.t)}` : '',
                  f: game.current?.f.map((f) => f.state + (f.move ? ':' + f.move : '')).join(' '),
                })
            }
            last = t
            spent = 0
            sizes.add(`${world.post.w}x${world.post.h}`)
            for (const f of game.current?.f || []) {
              f.meter = Math.max(f.meter, 3)
            }
            if (t - t0 > seconds * 1000) {
              done()
              return
            }
            requestAnimationFrame(loop)
          }
          requestAnimationFrame(loop)
        })
        const perf: Performance & { memory?: { usedJSHeapSize: number } } = performance
        const mid = (a: number[], k = 0.5) => {
            const s = [...a].sort((x, y) => x - y)
            return Math.round(s[Math.floor((s.length - 1) * k)] * 10) / 10
          },
          e = world.gl.getContext(),
          x = e.getExtension('WEBGL_debug_renderer_info'),
          marks = Object.fromEntries(
            performance
              .getEntriesByType('mark')
              .filter((m) => /^start:/.test(m.name))
              .map((m) => [m.name, Math.round(m.startTime)]),
          )
        return {
          card: x && String(e.getParameter(x.UNMASKED_RENDERER_WEBGL)),
          recorded: world.mocap,
          marks,
          pictures: gaps.length,
          fps: Math.round((10000 * gaps.length) / gaps.reduce((a, b) => a + b, 0)) / 10,
          ms: { mid: mid(gaps), p95: mid(gaps, 0.95), p99: mid(gaps, 0.99), most: mid(gaps, 1) },
          page: { mid: mid(cpu), p95: mid(cpu, 0.95), p99: mid(cpu, 0.99), most: mid(cpu, 1) },
          k: game.size,
          sizes: [...sizes],
          scenes,
          late: late.length,
          worst: late.sort((a, b) => b.ms - a.ms).slice(0, 25),
          programs: world.gl.info.programs?.length ?? 0,
          memory: perf.memory ? Math.round(perf.memory.usedJSHeapSize / 1e6) : 0,
        }
      },
      [opt.seconds, opt.late],
    )
    const r: typeof measured & { start: number; errors: string[]; opt: typeof opt; profile?: [string, number][] } = {
      ...measured,
      start,
      errors,
      opt,
    }
    if (cdp) {
      const { profile } = await cdp.send('Profiler.stop'),
        own = new Map<string, number>(),
        at = new Map(profile.nodes.map((n) => [n.id, n]))
      const { samples, timeDeltas } = profile
      if (!samples || !timeDeltas) throw new Error('No profile samples')
      samples.forEach((id, i) => {
        const n = at.get(id)
        if (!n) throw new Error('Profile sample without function')
        const k = `${n.callFrame.functionName || '(none)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`
        own.set(k, (own.get(k) || 0) + timeDeltas[i] / 1000)
      })
      const all = [...own.values()].reduce((a, b) => a + b, 0)
      r.profile = [...own]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 60)
        .map(([k, v]) => [k, Math.round((1000 * v) / all) / 10])
      writeFileSync(join(out, 'page.cpuprofile'), JSON.stringify(profile))
    }
    writeFileSync(join(out, 'report.json'), JSON.stringify(r, null, 1))
    await page.screenshot({ path: join(out, 'end.jpg'), type: 'jpeg', quality: 85 })
    console.log(JSON.stringify({ ...r, worst: r.worst.slice(0, 14), profile: r.profile?.slice(0, 45) }))
    process.exitCode = errors.length ? 1 : 0
  } finally {
    await browser.close()
  }
} finally {
  await new Promise<void>((done, fail) => server.close((error) => (error ? fail(error) : done())))
}
