// @ts-nocheck
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer as http } from 'node:http'

const args = process.argv.slice(2),
  out = args[0],
  opt = {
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
for (let i = 1; i < args.length; i += 2) {
  const k = args[i].replace(/^--/, '')
  opt[k] = typeof opt[k] === 'number' ? +args[i + 1] : args[i + 1]
}
if (opt.measure) {
  opt.quality = 'low'
  opt.size = '480x270'
}
const cases = opt.cases.split(','),
  T = Date.now(),
  since = () => ((Date.now() - T) / 1000).toFixed(0) + 's',
  name = (one) => one.replace(/[:+]/g, '_'),
  box = process.env.MERGESTORM_BOX === '1' || process.platform === 'linux'
if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
const launch = async () =>
    (await import('playwright-core')).chromium.launch({
      headless: true,
      channel: box ? 'chromium' : undefined,
      args: [
        '--mute-audio',
        '--hide-scrollbars',
        '--force-color-profile=srgb',
        '--disable-dev-shm-usage',
        ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=metal']),
      ],
    }),
  [w, h] = opt.size.split('x').map(Number)

async function load(page) {
  await page.goto(`http://localhost:${opt.port}/dev/cinema.html?still&muted&quality=${opt.quality}${opt.query}`, {
    waitUntil: 'load',
    timeout: 180000,
  })
  await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 60000, polling: 200 })
  await page.evaluate(() => window.ready)
  await page.evaluate(() => import('/dev/scene_check.ts'))
  await page.evaluate(() => {
    document.getElementById('say').style.display = 'none'
  })
}
async function open_() {
  const browser = await launch(),
    page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: !!opt.touch, isMobile: !!opt.touch })
  let bad = 0
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && bad++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 500))
  })
  page.on('pageerror', (e) => {
    if (bad++ < 12) console.log('[pageerror]', String(e.stack || e).slice(0, 900))
  })
  page.on('crash', () => {
    console.log('the page crashed')
    process.exit(1)
  })
  await load(page)
  console.log('ready', since(), 'recorded cast:', await page.evaluate(() => world.mocap))
  return { browser, page }
}
async function shoot(page, o, one, from, to) {
  const [scene, side, x, gap, keys = 'T', pair] = one.split(':'),
    dir = join(o.out, name(one)),
    labels = {},
    T1 = Date.now(),
    took = () => ((Date.now() - T1) / 1000).toFixed(0) + 's'
  mkdirSync(dir, { recursive: true })
  await page.evaluate((c) => check.begin(c), {
    scene,
    side: +side,
    x: +x,
    gap: +gap,
    keys: keys.split('+'),
    pair: pair?.split('-'),
  })
  let s
  if (o.measure) {
    do s = await page.evaluate(() => check.next(60, 0))
    while (!s.done)
    writeFileSync(
      join(dir, 'trace.json'),
      JSON.stringify(await page.evaluate(() => ({ table: check.table, lines: check.lines }))),
    )
    return console.log('measured', one, took())
  }
  if (from) s = await page.evaluate((n) => check.next(n, 0), from)
  if (s?.done) return
  do {
    s = await page.evaluate((n) => check.next(n, 2), o.every)
    const n = String(s.n).padStart(4, '0')
    writeFileSync(join(dir, n + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90 }))
    labels[n] = `${s.n} t${s.t ?? '-'} s${s.shot + 1} ${s.state.join(' ')}`
  } while (!s.done && s.n < to)
  writeFileSync(join(dir, `labels${from}.json`), JSON.stringify(labels))
  console.log('drawn', one, from, 'to', s.n, took())
}
const cut = (o, k) => o.from + Math.round(((o.to - o.from) * k) / o.parts / o.every) * o.every,
  jobsOf = (o) =>
    o.cases
      .split(',')
      .flatMap((one) =>
        o.measure ? [[one, 0, 0]] : Array.from({ length: o.parts }, (_, i) => [one, cut(o, i), cut(o, i + 1)]),
      )
async function work(pages, o) {
  const [W, H] = o.size.split('x').map(Number)
  for (const p of pages)
    if (p.viewportSize().width !== W || p.viewportSize().height !== H) {
      await p.setViewportSize({ width: W, height: H })
      await p.waitForTimeout(150)
    }
  if (o.looks) {
    mkdirSync(o.out, { recursive: true })
    const list = JSON.parse(readFileSync(o.looks, 'utf8')),
      said = {}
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
  const { createServer } = await import('vite'),
    server = await createServer(CONFIG)
  await server.listen()
  const pages = (await Promise.all(Array.from({ length: opt.serve }, open_))).map((b) => b.page)
  let turn = Promise.resolve()
  http((q, a) => {
    let body = ''
    q.on('data', (d) => {
      body += d
    }).on('end', () => {
      if (!body) return a.end('open')
      const o = JSON.parse(body)
      turn = turn
        .then(async () => {
          if (o.reload) {
            server.moduleGraph.invalidateAll()
            await Promise.all(pages.map(load))
          }
          if (o.fresh)
            await Promise.all(
              pages.map((p) =>
                p.evaluate(async (v) => {
                  const R = await import('/src/cinema/recorded.ts')
                  for (const f of ['recorded_sable', 'recorded_mako'])
                    Object.assign(R.SCENES, (await import(`/src/cinema/${f}.ts?take=${v}`)).SCENES)
                }, Date.now()),
              ),
            )
          const said = []
          if (o.js) for (const p of pages) said.push(await p.evaluate(o.js))
          await work(pages, o)
          a.end(JSON.stringify(said))
        })
        .catch((e) => {
          console.log(e.message)
          a.statusCode = 500
          a.end(e.message)
        })
    })
  }).listen(5261)
  console.log('open', since())
}
async function sheets() {
  const browser = await launch()
  for (const one of cases) {
    const dir = join(out, name(one)),
      labels = Object.assign(
        {},
        ...readdirSync(dir)
          .filter((f) => f.startsWith('labels'))
          .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))),
      ),
      all = Object.keys(labels).sort(),
      pick = all.filter((_, i) => i % opt.sheet === 0),
      ch = Math.round((opt.small * h) / w),
      page = await browser.newPage({
        viewport: { width: opt.small * opt.cols, height: ch * Math.ceil(pick.length / opt.cols) },
      })
    await page.setContent(
      `<style>*{margin:0}body{display:grid;grid-template-columns:repeat(${opt.cols},${opt.small}px);background:#222}figure{position:relative;height:${ch}px}img{width:${opt.small}px;height:${ch}px;display:block}figcaption{position:absolute;left:3px;top:2px;font:600 11px monospace;color:#fff;background:#000a;padding:1px 4px}</style>` +
        pick
          .map(
            (n) =>
              `<figure><img src="data:image/jpeg;base64,${readFileSync(join(dir, n + '.jpg')).toString('base64')}"><figcaption>${labels[n]}</figcaption></figure>`,
          )
          .join(''),
    )
    await page.waitForTimeout(150)
    writeFileSync(join(dir, 'sheet.jpg'), await page.screenshot({ type: 'jpeg', quality: 86 }))
    await page.close()
    const f = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        String(60 / opt.every),
        '-pattern_type',
        'glob',
        '-i',
        join(dir, '*[0-9].jpg'),
        '-c:v',
        'libx264',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        join(dir, 'film.mp4'),
      ],
      { encoding: 'utf8' },
    )
    if (f.error || f.status) console.log('no film', f.stderr || f.error?.message)
  }
  await browser.close()
}
const addons = [
  'addons/environments/RoomEnvironment.js',
  'addons/libs/meshopt_decoder.module.js',
  'addons/loaders/GLTFLoader.js',
  'examples/jsm/environments/RoomEnvironment.js',
  'examples/jsm/geometries/RoundedBoxGeometry.js',
  'examples/jsm/libs/meshopt_decoder.module.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
].map((f) => 'three/' + f)
const CONFIG = {
  cacheDir: 'node_modules/.vite-supers',
  server: { port: opt.port, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: ['three', ...addons] },
}
opt.out = out
if (opt.serve) await serve()
else {
  let code = 0
  if (opt.use) {
    const { request } = await import('node:http'),
      answer = await new Promise((done, bad) => {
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
    await server.listen()
    const all = await Promise.all(Array.from({ length: Math.min(opt.parts, jobsOf(opt).length) }, open_))
    if (opt.js) for (const b of all) await b.page.evaluate(opt.js)
    await work(
      all.map((b) => b.page),
      opt,
    )
    for (const b of all) await b.browser.close()
    await server.close()
  }
  if (!opt.measure && opt.cases) await sheets()
  console.log('all done', since())
  process.exit(code)
}
