// @ts-nocheck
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
for (let i = 2; i < args.length; i += 2) {
  const k = args[i].replace(/^--/, '')
  opt[k] = typeof opt[k] === 'number' ? +args[i + 1] : args[i + 1]
}
const TYPE = {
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
const fileOf = (url) => {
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
await new Promise((go) => server.listen(opt.port, 'localhost', go))
const win = process.platform === 'win32',
  box = process.platform === 'linux',
  [w, h] = opt.size.split('x').map(Number)
if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
const { chromium } = await import('playwright-core'),
  free = opt.vsync ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']
const browser = await chromium.launch({
  headless: !win,
  channel: win ? 'chrome' : box ? 'chromium' : undefined,
  args: [
    '--mute-audio',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    `--window-size=${w + 40},${h + 140}`,
    '--window-position=0,0',
    ...free,
    ...(box ? ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
  ],
})
const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: opt.scale,
    hasTouch: !!opt.touch,
    isMobile: !!opt.touch,
  }),
  errors = []
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300))
})
if (opt.seed)
  await page.addInitScript((n) => {
    let s = n
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }, opt.seed)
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
  () => window.game?.match && window.game.match.phase !== 'off' && performance.getEntriesByName('start: done').length,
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
const r = await page.evaluate(
  ([seconds, limit]) =>
    new Promise((done) => {
      const { game, world } = window,
        gaps = [],
        cpu = [],
        late = [],
        sizes = new Set(),
        scenes = {},
        t0 = performance.now(),
        tick = game.tick.bind(game)
      let last = 0,
        spent = 0
      game.tick = (x) => {
        const t = performance.now()
        tick(x)
        spent = performance.now() - t
      }
      const loop = (t) => {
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
              phase: game.match?.phase,
              scene: s ? `${s.id}@${Math.round(s.t)}` : '',
              f: game.match?.f.map((f) => f.state + (f.move ? ':' + f.move : '')).join(' '),
            })
        }
        last = t
        spent = 0
        sizes.add(`${world.post.w}x${world.post.h}`)
        for (const f of game.match?.f || []) {
          f.meter = Math.max(f.meter, 3)
        }
        if (t - t0 > seconds * 1000) {
          const mid = (a, k = 0.5) => {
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
          return done({
            card: x && e.getParameter(x.UNMASKED_RENDERER_WEBGL),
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
            programs: world.gl.info.programs.length,
            memory: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0,
          })
        }
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    }),
  [opt.seconds, opt.late],
)
r.start = start
r.errors = errors
r.opt = opt
if (cdp) {
  const { profile } = await cdp.send('Profiler.stop'),
    own = new Map(),
    at = new Map(profile.nodes.map((n) => [n.id, n]))
  profile.samples.forEach((id, i) => {
    const n = at.get(id),
      k = `${n.callFrame.functionName || '(none)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`
    own.set(k, (own.get(k) || 0) + profile.timeDeltas[i] / 1000)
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
await browser.close()
server.close()
process.exit(errors.length ? 1 : 0)
