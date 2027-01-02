import { parseOptions } from './options.ts'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2),
  out = args[0],
  opt = {
    url: '',
    size: '960x540',
    cols: 3,
    js: Array<string>(),
    scale: 1,
    wait: 0,
    port: 5250,
    each: '',
    quality: 88,
    touch: 0,
  }
parseOptions(args.slice(1), opt)
if (!opt.js.length) opt.js.push('0')
const box = process.env.MERGESTORM_BOX === '1' || process.platform === 'linux'
if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
const server = await createServer({
  cacheDir: `node_modules/.vite-${opt.port}`,
  server: { port: opt.port, hmr: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { include: ['three'], entries: [opt.url.split('?')[0] || 'index.html'] },
})
try {
  await server.listen()
  const port = server.config.server.port
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME || undefined,
    channel: process.env.CHROME ? undefined : box ? 'chromium' : undefined,
    args: [
      '--mute-audio',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      ...(box
        ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
        : ['--use-angle=metal', '--enable-gpu-rasterization']),
    ],
  })
  try {
    const [w, h] = opt.size.split('x').map(Number)
    const page = await browser.newPage({
      viewport: { width: w, height: h },
      hasTouch: !!opt.touch,
      isMobile: !!opt.touch,
    })
    let bad = 0,
      seen = 0
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) {
        if (m.type() === 'error') bad++
        if (seen++ < 30) console.log(`[${m.type()}]`, m.text().slice(0, 1200))
      }
    })
    page.on('pageerror', (e) => {
      bad++
      console.log('[pageerror]', String(e.stack || e).slice(0, 1500))
    })
    const t0 = Date.now()
    await page.goto(`http://localhost:${port}/${opt.url}`, { waitUntil: 'load', timeout: 120000 })
    await page
      .waitForFunction(() => window.ready !== undefined, null, { timeout: 120000 })
      .catch(() => console.log('window.ready never appeared'))
    await page.evaluate(() => window.ready)
    console.log('page ready', ((Date.now() - t0) / 1000).toFixed(1) + 's')
    const shots: Buffer[] = []
    for (const js of opt.js) {
      const t = Date.now()
      const answer = await page
        .evaluate(js.includes(';') ? `(async()=>{${js}})()` : `(async()=>{ return ${js} })()`)
        .catch((e: unknown) => {
          bad++
          return 'ERROR ' + (e instanceof Error ? e.message : String(e)).slice(0, 600)
        })
      if (opt.wait) await page.waitForTimeout(opt.wait)
      shots.push(await page.screenshot({ type: 'jpeg', quality: 92 }))
      console.log(
        ((Date.now() - t) / 1000).toFixed(1) + 's',
        js.slice(0, 90),
        answer === undefined ? '' : JSON.stringify(answer)?.slice(0, 1500),
      )
    }
    mkdirSync(dirname(out), { recursive: true })
    if (opt.each) {
      mkdirSync(opt.each, { recursive: true })
      shots.forEach((s, i) => writeFileSync(join(opt.each, String(i).padStart(3, '0') + '.jpg'), s))
    }
    const cols = Math.min(opt.cols, shots.length),
      rows = Math.ceil(shots.length / cols),
      cw = Math.round(w * opt.scale),
      ch = Math.round(h * opt.scale)
    const sheet = await browser.newPage({ viewport: { width: cw * cols, height: ch * rows } })
    await sheet.setContent(
      `<style>*{margin:0}body{display:grid;grid-template-columns:repeat(${cols},${cw}px);background:#222}figure{position:relative;height:${ch}px}img{width:${cw}px;height:${ch}px;display:block}figcaption{position:absolute;left:3px;top:2px;font:600 11px monospace;color:#fff;background:#000a;padding:1px 4px}</style>` +
        shots
          .map(
            (s, i) =>
              `<figure><img src="data:image/jpeg;base64,${s.toString('base64')}"><figcaption>${opt.js[i].replace(/</g, '&lt;').slice(0, 70)}</figcaption></figure>`,
          )
          .join(''),
    )
    await sheet.waitForTimeout(150)
    writeFileSync(out, await sheet.screenshot({ type: 'jpeg', quality: opt.quality }))
    console.log('wrote', out, `${cw * cols}x${ch * rows}`, bad ? `(${bad} console problems)` : '')
    process.exitCode = bad ? 1 : 0
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
