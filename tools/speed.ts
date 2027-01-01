import { openCapture, addons } from './capture.ts'
import { parseOptions } from './options.ts'
type Speed = Window['speed']
type Pass = Awaited<ReturnType<Speed['passes']>>
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const args = process.argv.slice(2),
  out = args[0],
  opt = {
    size: '1920x1080',
    scale: 1,
    places: 'middle,right,blow,lastlight@92',
    passes: 30,
    parts: '',
    script: 900,
    play: 20,
    vsync: 0,
    quality: 'high',
    touch: 0,
    clock: 0,
    memory: 0,
    stage: '',
    local: '',
    shot: 1,
    js: '',
    shaders: '',
    port: 5262,
    query: '',
  }
if (!out) throw new Error('Expected a directory for the report')
parseOptions(args.slice(1), opt)
mkdirSync(out, { recursive: true })
if (opt.stage) cpSync(opt.stage, 'public/stage', { recursive: true })
if (opt.local) {
  mkdirSync('public/local', { recursive: true })
  cpSync(opt.local, 'public/local', { recursive: true })
}
const smi = (...a: string[]) => {
    const r = spawnSync('nvidia-smi', a, { encoding: 'utf8' })
    return (r.stdout || r.stderr || String(r.error || '')).trim()
  },
  win = process.platform === 'win32',
  [w, h] = opt.size.split('x').map(Number)
const errors: string[] = []
try {
  if (opt.clock) console.log(smi('-lgc', `${opt.clock},${opt.clock}`))
  if (opt.memory) console.log(smi('-lmc', `${opt.memory},${opt.memory}`))
  const { createServer } = await import('vite'),
    server = await createServer({
      cacheDir: 'node_modules/.vite-speed',
      server: { port: opt.port, strictPort: true, hmr: false, watch: null },
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true, include: ['three', ...addons] },
    })
  try {
    await server.listen()
    const browser = await openCapture(opt, ['--force-color-profile=srgb', '--enable-webgl-developer-extensions'])
    try {
      const page = await browser.newPage({
        viewport: { width: w, height: h },
        deviceScaleFactor: opt.scale,
        hasTouch: !!opt.touch,
        isMobile: !!opt.touch,
      })
      let shown = 0
      page.on('console', (m) => {
        if (!['error', 'warning'].includes(m.type())) return
        const text = m.text().slice(0, 300)
        if (m.type() === 'error' || errors.length < 15) errors.push(text)
        if (shown++ < 15) console.log(`[${m.type()}]`, text)
      })
      page.on('pageerror', (e) => {
        errors.push(String(e.stack || e).slice(0, 600))
        console.log('[pageerror]', String(e.stack || e).slice(0, 600))
      })
      interface Report {
        opt: typeof opt
        errors: string[]
        card?: string
        timer?: boolean
        cast?: boolean
        dots?: number[]
        programs?: number
        places?: Record<string, Pass>
        parts?: Record<string, Pass>
        script?: Awaited<ReturnType<Speed['script']>>
        play?: Awaited<ReturnType<Speed['play']>>
        clocks?: string
      }
      const report: Report = { opt, errors },
        keep = () => writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1)),
        T = Date.now(),
        since = () => ((Date.now() - T) / 1000).toFixed(0) + 's'
      await page.goto(`http://localhost:${opt.port}/index.html?still&muted&quality=${opt.quality}${opt.query}`, {
        waitUntil: 'load',
        timeout: 300000,
      })
      await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 300000, polling: 200 })
      await page.evaluate(() => window.ready)
      await page.evaluate(async (path) => {
        await import(path)
      }, '/dev/speed.ts')
      report.card = await page.evaluate(() => window.speed.card)
      report.timer = await page.evaluate(() => window.speed.timer)
      report.cast = await page.evaluate(() => window.world.mocap)
      report.dots = await page.evaluate(() => window.speed.size())
      report.programs = await page.evaluate(() => window.world.gl.info.programs?.length ?? 0)
      console.log(
        'ready',
        since(),
        report.card,
        'clock of the card:',
        report.timer,
        'recorded cast:',
        report.cast,
        report.dots.join('x'),
      )
      keep()
      if (opt.js) console.log(JSON.stringify(await page.evaluate(opt.js)))
      if (opt.shaders) {
        mkdirSync(join(out, 'shaders'), { recursive: true })
        const list = await page.evaluate((p) => window.speed.shaders(p), opt.shaders)
        list.forEach((x, i) => {
          const n = join(out, 'shaders', `${String(i).padStart(3, '0')}_${x.name}`)
          writeFileSync(n + '.vert', x.vert)
          writeFileSync(n + '.frag', x.frag)
          writeFileSync(n + '.hlsl', x.card)
          if (x.log) {
            writeFileSync(n + '.log', x.log)
            console.log(
              'LOG',
              x.name,
              x.log
                .split('\n')
                .filter((l) => /warning|error/i.test(l))
                .map((l) => l.replace(/^.*?(warning|error)/i, '$1'))
                .slice(0, 6)
                .join(' | '),
            )
          }
        })
        console.log(since(), list.length, 'programs written')
      }
      report.places = {}
      for (const p of opt.places.split(',').filter(Boolean)) {
        const r = (report.places[p] = await page.evaluate(({ place, n }) => window.speed.passes(place, n), {
          place: p,
          n: opt.passes,
        }))
        if (opt.shot)
          writeFileSync(join(out, p.replace('@', '_') + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 92 }))
        console.log(
          since(),
          p,
          'card',
          r.gpu,
          'ms, processor',
          r.cpu,
          'ms',
          JSON.stringify(r.passes),
          JSON.stringify(r.draws),
        )
        keep()
      }
      report.parts = {}
      for (const p of opt.parts.split(',').filter(Boolean)) {
        const r = (report.parts[p] = await page.evaluate((a) => window.speed.parts(a), p))
        console.log(
          since(),
          'parts of',
          p,
          r.gpu,
          JSON.stringify(Object.fromEntries(Object.entries(r.passes).slice(0, 34))),
        )
        keep()
      }
      if (opt.script) {
        report.script = await page.evaluate((n) => window.speed.script(n), opt.script)
        console.log(since(), 'script', JSON.stringify(report.script))
        keep()
      }
      if (opt.clock || win) {
        report.clocks = smi('--query-gpu=name,clocks.gr,clocks.mem,utilization.gpu,power.draw', '--format=csv')
        console.log(report.clocks)
      }
      if (opt.play) {
        report.play = await page.evaluate((n) => window.speed.play(n), opt.play)
        console.log(since(), 'play', JSON.stringify(report.play))
        keep()
      }
      console.log('all done', since())
      process.exitCode = errors.some((e) => /error/i.test(e)) ? 1 : 0
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
} finally {
  if (opt.clock) smi('-rgc')
  if (opt.memory) smi('-rmc')
}
