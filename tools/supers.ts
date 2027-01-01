import { launchFilm, sheet, addons, type Label } from './capture.ts'

import type { Page, Browser } from 'playwright-core'
import type { InlineConfig } from 'vite'
import { isRecord, isList } from '../src/data.ts'
import { parseOptions } from './options.ts'
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createServer as http } from 'node:http'

const args = process.argv.slice(2),
  out = args[0],
  opt = {
    out,
    cases: 'lastlight:0:-.6:1.2:T,steelmill:0:-.6:1.2:T',
    size: '960x540',
    every: 2,
    sheet: 4,
    cols: 6,
    small: 480,
    measure: 0,
    quality: 'high',
    from: 0,
    to: 720,
    parts: 3,
    query: '',
    js: '',
    touch: 0,
    port: 5260,
    child: 0,
    serve: 0,
    use: 0,
    fresh: 0,
    reload: 0,
    looks: '',
  }
parseOptions(args.slice(1), opt)
type Options = typeof opt
type Job = [one: string, from: number, to: number]
function validOptions(value: unknown): value is Options {
  return isRecord(value) && Object.entries(opt).every(([k, v]) => typeof value[k] === typeof v)
}
function labelsOf(dir: string) {
  const collected: Record<string, string> = {}
  for (const file of readdirSync(dir).filter((f) => f.startsWith('labels'))) {
    const data: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    if (!isRecord(data)) throw new Error('Missing labels in ' + file)
    for (const [n, text] of Object.entries(data)) {
      if (typeof text !== 'string') throw new Error('Malformed label in ' + file)
      collected[n] = text
    }
  }
  return collected
}
if (opt.measure) {
  opt.quality = 'low'
  opt.size = '480x270'
}
const cases = opt.cases.split(','),
  T = Date.now(),
  since = () => ((Date.now() - T) / 1000).toFixed(0) + 's',
  name = (one: string) => one.replace(/[:+]/g, '_'),
  [w, h] = opt.size.split('x').map(Number)

async function load(page: Page) {
  await page.goto(`http://localhost:${opt.port}/dev/cinema.html?still&muted&quality=${opt.quality}${opt.query}`, {
    waitUntil: 'load',
    timeout: 180000,
  })
  await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 60000, polling: 200 })
  await page.evaluate(() => window.ready)
  await page.evaluate(async (path) => {
    await import(path)
  }, '/dev/scene_check.ts')
  await page.evaluate(() => {
    const say = document.getElementById('say')
    if (say) say.style.display = 'none'
  })
}
async function openPage(browsers: Browser[]) {
  const browser = await launchFilm()
  browsers.push(browser)
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    hasTouch: !!opt.touch,
    isMobile: !!opt.touch,
  })
  let bad = 0
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && bad++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 500))
  })
  page.on('pageerror', (e) => {
    if (bad++ < 12) console.log('[pageerror]', String(e.stack || e).slice(0, 900))
  })
  page.on('crash', () => {
    console.error('the page crashed')
    if (opt.serve) process.exit(1)
    process.exitCode = 1
  })
  await load(page)
  console.log('ready', since(), 'recorded cast:', await page.evaluate(() => window.world.mocap))
  return { browser, page }
}
async function shoot(page: Page, o: Options, one: string, from: number, to: number) {
  const [scene, side, x, gap, keys = 'T', pair] = one.split(':'),
    dir = join(o.out, name(one)),
    labels: Record<string, string> = {},
    T1 = Date.now(),
    took = () => ((Date.now() - T1) / 1000).toFixed(0) + 's'
  mkdirSync(dir, { recursive: true })
  await page.evaluate((c) => window.check.begin(c), {
    scene,
    side: +side,
    x: +x,
    gap: +gap,
    keys: keys.split('+'),
    pair: pair?.split('-'),
  })
  let s
  if (o.measure) {
    do s = await page.evaluate(() => window.check.next(60, 0))
    while (!s.done)
    writeFileSync(
      join(dir, 'trace.json'),
      JSON.stringify(await page.evaluate(() => ({ table: window.check.table, lines: window.check.lines }))),
    )
    return console.log('measured', one, took())
  }
  if (from) s = await page.evaluate((n) => window.check.next(n, 0), from)
  if (s?.done) return
  do {
    s = await page.evaluate((n) => window.check.next(n, 2), o.every)
    const n = String(s.n).padStart(4, '0')
    writeFileSync(join(dir, n + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90 }))
    labels[n] = `${s.n} t${s.t ?? '-'} s${s.shot + 1} ${s.state.join(' ')}`
  } while (!s.done && s.n < to)
  writeFileSync(join(dir, `labels${from}.json`), JSON.stringify(labels))
  console.log('drawn', one, from, 'to', s.n, took())
}
const cut = (o: Options, k: number) => o.from + Math.round(((o.to - o.from) * k) / o.parts / o.every) * o.every,
  jobsOf = (o: Options): Job[] =>
    o.cases
      .split(',')
      .flatMap((one): Job[] =>
        o.measure ? [[one, 0, 0]] : Array.from({ length: o.parts }, (_, i) => [one, cut(o, i), cut(o, i + 1)]),
      )
async function work(pages: Page[], o: Options) {
  const [W, H] = o.size.split('x').map(Number)
  for (const p of pages)
    if (p.viewportSize()?.width !== W || p.viewportSize()?.height !== H) {
      await p.setViewportSize({ width: W, height: H })
      await p.waitForTimeout(150)
    }
  if (o.looks) {
    mkdirSync(o.out, { recursive: true })
    const list: unknown = JSON.parse(readFileSync(o.looks, 'utf8')),
      said: Record<string, unknown> = {}
    if (
      !isList(list) ||
      !list.every(
        (look): look is [string, string] =>
          isList(look) && look.length === 2 && look.every((v) => typeof v === 'string'),
      )
    )
      throw new Error('Expected pairs of labels and scripts')
    let i = 0
    await Promise.all(
      pages.map(async (page) => {
        while (i < list.length) {
          const [n, js] = list[i++]
          said[n] = await page.evaluate(js)
          writeFileSync(join(o.out, n + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 92 }))
        }
      }),
    )
    writeFileSync(join(o.out, 'looks.json'), JSON.stringify(said, null, 1))
    console.log('looked', list.length, since())
  }
  if (!o.cases) return
  const jobs = jobsOf(o)
  await Promise.all(
    pages.map(async (page) => {
      for (let j; (j = jobs.shift());) await shoot(page, o, ...j)
    }),
  )
}
async function serve() {
  const browsers: Browser[] = []
  const { createServer } = await import('vite'),
    server = await createServer(CONFIG)
  await server.listen()
  const pages = (await Promise.all(Array.from({ length: opt.serve }, () => openPage(browsers)))).map((b) => b.page)
  let turn = Promise.resolve()
  http((q, a) => {
    let body = ''
    q.on('data', (d) => {
      body += d
    }).on('end', () => {
      if (!body) return a.end('open')
      turn = turn
        .then(async () => {
          const o: unknown = JSON.parse(body)
          if (!validOptions(o)) throw new Error('Invalid filming options')
          if (o.reload) {
            server.moduleGraph.invalidateAll()
            await Promise.all(pages.map(load))
          }
          if (o.fresh)
            await Promise.all(
              pages.map((p) =>
                p.evaluate(async (v) => {
                  const path = '/src/cinema/recorded.ts'
                  const R: unknown = await import(path)
                  if (!R || typeof R !== 'object' || !('SCENES' in R) || !R.SCENES || typeof R.SCENES !== 'object')
                    throw new Error('No recorded scenes')
                  for (const f of ['recorded_sable', 'recorded_mako']) {
                    const next: unknown = await import(`/src/cinema/${f}.ts?take=${v}`)
                    if (
                      !next ||
                      typeof next !== 'object' ||
                      !('SCENES' in next) ||
                      !next.SCENES ||
                      typeof next.SCENES !== 'object'
                    )
                      throw new Error('No scenes in ' + f)
                    Object.assign(R.SCENES, next.SCENES)
                  }
                }, Date.now()),
              ),
            )
          const said: unknown[] = []
          if (o.js) for (const p of pages) said.push(await p.evaluate(o.js))
          await work(pages, o)
          a.end(JSON.stringify(said))
        })
        .catch((e: unknown) => {
          const message = e instanceof Error ? e.message : String(e)
          console.log(message)
          a.statusCode = 500
          a.end(message)
        })
    })
  }).listen(5261, 'localhost')
  console.log('open', since())
}
async function sheets() {
  const browser = await launchFilm()
  try {
    for (const one of cases) {
      const dir = join(out, name(one)),
        labels = labelsOf(dir),
        all = Object.keys(labels)
          .sort()
          .map<Label>((n) => [n + '.jpg', labels[n]])
      await sheet(browser, dir, all, opt, '*[0-9].jpg')
    }
  } finally {
    await browser.close()
  }
}
const CONFIG: InlineConfig = {
  cacheDir: 'node_modules/.vite-supers',
  server: { port: opt.port, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: ['three', ...addons] },
}
if (opt.serve) await serve()
else {
  let code = 0
  if (opt.use) {
    const { request } = await import('node:http'),
      answer = await new Promise<[number | undefined, string]>((done, bad) => {
        const q = request({ port: 5261, method: 'POST' }, (r) => {
          let t = ''
          r.on('data', (d) => {
            t += d
          }).on('end', () => done([r.statusCode, t]))
        })
        q.on('error', bad)
        q.end(
          JSON.stringify({ ...opt, out: join(process.cwd(), out), looks: opt.looks && join(process.cwd(), opt.looks) }),
        )
      })
    console.log(answer[1].slice(0, 6000))
    code = answer[0] === 200 ? 0 : 1
  } else {
    const { createServer } = await import('vite'),
      server = await createServer(CONFIG)
    const browsers: Browser[] = []
    try {
      await server.listen()
      const all = await Promise.all(
        Array.from({ length: Math.min(opt.parts, jobsOf(opt).length) }, () => openPage(browsers)),
      )
      if (opt.js) for (const b of all) await b.page.evaluate(opt.js)
      await work(
        all.map((b) => b.page),
        opt,
      )
    } finally {
      await Promise.all([...browsers.map((b) => b.close()), server.close()])
    }
  }
  if (!opt.measure && opt.cases) await sheets()
  console.log('all done', since())
  if (code) process.exitCode = code
}
