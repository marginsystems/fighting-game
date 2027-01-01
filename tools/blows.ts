import { launchFilm, sheet, addons, type Label } from './capture.ts'
import type { BlowLine } from '../dev/blow_check.ts'
import { parseOptions } from './options.ts'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2),
  out = args[0],
  opt = {
    cases: 'sable-mako:0:1.1:A+B+C',
    size: '960x540',
    every: 1,
    parts: 3,
    cols: 6,
    small: 480,
    sheet: 2,
    measure: 0,
    quality: 'high',
    most: 150,
    port: 5270,
    touch: 0,
  }
parseOptions(args.slice(1), opt)
if (opt.measure) {
  opt.quality = 'low'
  opt.size = '480x270'
}
const T = Date.now(),
  since = () => ((Date.now() - T) / 1000).toFixed(0) + 's',
  [w, h] = opt.size.split('x').map(Number)
const { createServer } = await import('vite'),
  server = await createServer({
    cacheDir: 'node_modules/.vite-blows',
    server: { port: opt.port, strictPort: true, hmr: false, watch: null },
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: ['three', ...addons, 'three/addons/utils/SkeletonUtils.js'] },
  })
try {
  await server.listen()
  const every = (list: string[], keys: string[]) =>
      list.flatMap((w) => list.flatMap((o) => keys.map((k) => `${w}-${o}:0:1.1:${k}`))),
    ALL = ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram', 'ranger'],
    PLAIN = ['A', 'B', 'C', 'dA', 'dB', 'dC', 'S', 'fS']
  const wanted =
    opt.cases === 'all'
      ? every(ALL, PLAIN)
      : opt.cases === 'hers'
        ? every(ALL, PLAIN).filter((c) => /ranger/.test(c))
        : opt.cases.split(',')
  const jobs = wanted.map((one) => {
      const [pair, side, gap, keys, guard] = one.split(':'),
        [who, foe] = pair.split('-')
      return {
        name: one.replace(/[:+]/g, '_'),
        who,
        foe,
        side: +side,
        gap: +gap,
        keys: keys.split('+'),
        guard: guard === 'guard',
      }
    }),
    told: string[] = []
  let made = 0

  async function worker() {
    const b = await launchFilm(process.env.BROWSER || undefined)
    try {
      const page = await b.newPage({ viewport: { width: w, height: h }, hasTouch: !!opt.touch, isMobile: !!opt.touch })
      page.setDefaultTimeout(180000)
      let bad = 0
      page.on('console', (m) => {
        if (['error', 'warning'].includes(m.type()) && bad++ < 8) console.log(`[${m.type()}]`, m.text().slice(0, 400))
      })
      page.on('pageerror', (e) => {
        if (bad++ < 8) console.log('[pageerror]', String(e.stack || e).slice(0, 700))
      })
      await page.goto(`http://localhost:${opt.port}/dev/cinema.html?still&muted&quality=${opt.quality}`, {
        waitUntil: 'load',
      })
      await page.waitForFunction(() => window.ready !== undefined, null, { polling: 200 })
      await page.evaluate(() => window.ready)
      await page.evaluate(async (path) => {
        await import(path)
      }, '/dev/blow_check.ts')
      await page.evaluate(() => {
        const say = document.getElementById('say')
        if (say) say.style.display = 'none'
      })
      for (let j; (j = jobs.shift());) {
        const dir = join(out, j.name),
          labels: Label[] = []
        mkdirSync(dir, { recursive: true })
        await page.evaluate((o) => window.blow.begin(o), j)
        let s,
          n = 0
        if (opt.measure) n = await page.evaluate((most) => window.blow.run(most), opt.most)
        else
          do {
            const draw = n % opt.every === 0
            s = await page.evaluate((d) => window.blow.step(d), draw)
            n++
            if (draw) {
              const f = String(n).padStart(3, '0') + '.jpg'
              writeFileSync(join(dir, f), await page.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 }))
              labels.push([f, `${n} ${s.state.join(' ')} f${s.f}${s.stop ? ' stop' + s.stop : ''}`])
            }
          } while (!s.done && n < opt.most)
        const lines = await page.evaluate(() => window.blow.lines)
        writeFileSync(join(dir, 'trace.json'), JSON.stringify(lines))
        if (opt.measure) made++
        told.push(...read(j, lines))
        if (!opt.measure) await sheet(b, dir, labels, opt, '[0-9]*.jpg', 120000)
        if (!opt.measure || made % 40 === 0) console.log('done', j.name, n, since())
      }
    } finally {
      await b.close()
    }
  }
  function read(j: { name: string }, lines: BlowLine[]) {
    const list: string[] = []
    lines.forEach((l, i) => {
      for (const e of l.heard || []) {
        if (e.move === 'shot') {
          list.push(`${j.name.padEnd(30)} ${e.name.padEnd(5)} shot`)
          continue
        }
        const limb = Object.entries(l.tips).sort((a, b) => a[1][0] - b[1][0])[0][0],
          stop = []
        for (let k = i; k < lines.length && (k === i || lines[k - 1].stop > 0); k++) stop.push(lines[k].tips[limb][0])
        const near = lines.slice(Math.max(0, i - 3), i + 14),
          d = near.map((x) => x.tips[limb][0]),
          go = near.map((x) =>
            Math.hypot(x.head[0] - lines[Math.max(0, i - 1)].head[0], x.head[1] - lines[Math.max(0, i - 1)].head[1]),
          )
        list.push(
          `${j.name.padEnd(30)} ${e.name.padEnd(5)} ${String(e.move).padEnd(4)} ${limb.padEnd(5)} on ${l.tips[limb][1].padEnd(6)} contact ${String(l.tips[limb][0]).padStart(6)} cm | freeze ${String(Math.min(...stop)).padStart(6)} to ${String(Math.max(...stop)).padStart(5)} | deepest ${String(Math.min(...d)).padStart(6)} | trunks ${String(Math.max(...near.map((x) => x.trunk))).padStart(5)} | head moved ${String(Math.round(Math.max(...go) * 100)).padStart(3)} cm`,
        )
      }
    })
    if (!list.length) list.push(`${j.name.padEnd(30)} met nothing`)
    return list
  }
  await Promise.all(Array.from({ length: Math.min(opt.parts, jobs.length) }, worker))
  told.sort().forEach((t) => console.log(t))
  writeFileSync(join(out, 'blows.txt'), told.join('\n') + '\n')
  console.log('all done', since())
} finally {
  await server.close()
}
