// Films plain blows from the camera of the game and measures where they end: does the fist stop on the body, or go through it?
//   node tools/blows.mjs shots/before --cases 'sable-mako:0:1.1:A+B+C,ranger-mako:0:1.1:A' --size 960x540 --every 1 --parts 3
// A case is who-foe:side:gap:keys, and :guard behind it when the other one blocks. keys: a string, each press waits for the blow before it to land. dA is down and A, fS forward and S.
// --cases all: every plain move of everybody against everybody, --cases hers: only those with Dawn Mage
// --measure 1 draws nothing and only writes the numbers. Prints one line for each blow: how deep the limb is inside the body, below zero is inside.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const args = process.argv.slice(2), out = args[0], opt = { cases: 'sable-mako:0:1.1:A+B+C', size: '960x540', every: 1, parts: 3, cols: 6, small: 480, sheet: 2, measure: 0, quality: 'high', most: 150, port: 5270, touch: 0 }
for (let i = 1; i < args.length; i += 2) { const k = args[i].replace(/^--/, ''); opt[k] = typeof opt[k] === 'number' ? +args[i + 1] : args[i + 1] }
if (opt.measure) { opt.quality = 'low'; opt.size = '480x270' }
const T = Date.now(), since = () => ((Date.now() - T) / 1000).toFixed(0) + 's', box = process.env.MERGESTORM_BOX === '1' || process.platform === 'linux', [w, h] = opt.size.split('x').map(Number); if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
const launch = async () => (await import('playwright-core')).chromium.launch({ headless: true, channel: box ? 'chromium' : undefined, executablePath: process.env.BROWSER || undefined, args: ['--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-dev-shm-usage', ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=metal'])] })
const addons = ['addons/environments/RoomEnvironment.js', 'addons/libs/meshopt_decoder.module.js', 'addons/loaders/GLTFLoader.js', 'addons/utils/SkeletonUtils.js', 'examples/jsm/environments/RoomEnvironment.js', 'examples/jsm/geometries/RoundedBoxGeometry.js', 'examples/jsm/libs/meshopt_decoder.module.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js'].map((f) => 'three/' + f)
const { createServer } = await import('vite'), server = await createServer({ cacheDir: 'node_modules/.vite-blows', server: { port: opt.port, strictPort: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: ['three', ...addons] } }); await server.listen()
const every = (list, keys) => list.flatMap((w) => list.flatMap((o) => keys.map((k) => `${w}-${o}:0:1.1:${k}`))), ALL = ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram', 'ranger'], PLAIN = ['A', 'B', 'C', 'dA', 'dB', 'dC', 'S', 'fS']
const wanted = opt.cases === 'all' ? every(ALL, PLAIN) : opt.cases === 'hers' ? every(ALL, PLAIN).filter((c) => /ranger/.test(c)) : opt.cases.split(',')
const jobs = wanted.map((one) => { const [pair, side, gap, keys, guard] = one.split(':'), [who, foe] = pair.split('-'); return { name: one.replace(/[:+]/g, '_'), who, foe, side: +side, gap: +gap, keys: keys.split('+'), guard: guard === 'guard' } }), told = []; let made = 0

async function worker() {
  const b = await launch(), page = await b.newPage({ viewport: { width: w, height: h }, hasTouch: !!opt.touch, isMobile: !!opt.touch }); page.setDefaultTimeout(180000); let bad = 0
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && bad++ < 8) console.log(`[${m.type()}]`, m.text().slice(0, 400)) }); page.on('pageerror', (e) => { if (bad++ < 8) console.log('[pageerror]', String(e.stack || e).slice(0, 700)) })
  await page.goto(`http://localhost:${opt.port}/dev/cinema.html?still&muted&quality=${opt.quality}`, { waitUntil: 'load' }); await page.waitForFunction(() => window.ready !== undefined, null, { polling: 200 }); await page.evaluate(() => window.ready); await page.evaluate(() => import('/dev/blow_check.js')); await page.evaluate(() => { document.getElementById('say').style.display = 'none' })
  for (let j; (j = jobs.shift());) {
    const dir = join(out, j.name), labels = []; mkdirSync(dir, { recursive: true }); await page.evaluate((o) => blow.begin(o), j); let s, n = 0
    if (opt.measure) n = await page.evaluate((most) => blow.run(most), opt.most); else do { const draw = n % opt.every === 0; s = await page.evaluate((d) => blow.step(d), draw); n++; if (draw) { const f = String(n).padStart(3, '0') + '.jpg'; writeFileSync(join(dir, f), await page.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 })); labels.push([f, `${n} ${s.state.join(' ')} f${s.f}${s.stop ? ' stop' + s.stop : ''}`]) } } while (!s.done && n < opt.most)
    const lines = await page.evaluate(() => blow.lines); writeFileSync(join(dir, 'trace.json'), JSON.stringify(lines)); if (opt.measure) made++; told.push(...read(j, lines)); if (!opt.measure) await sheet(b, dir, labels)
    if (!opt.measure || made % 40 === 0) console.log('done', j.name, n, since())
  }
  await b.close()
}
async function sheet(b, dir, labels) {
  const { readFileSync } = await import('node:fs'), pick = labels.filter((_, i) => i % opt.sheet === 0), ch = Math.round(opt.small * h / w), page = await b.newPage({ viewport: { width: opt.small * opt.cols, height: ch * Math.ceil(pick.length / opt.cols) } })
  await page.setContent(`<style>*{margin:0}body{display:grid;grid-template-columns:repeat(${opt.cols},${opt.small}px);background:#222}figure{position:relative;height:${ch}px}img{width:${opt.small}px;height:${ch}px;display:block}figcaption{position:absolute;left:3px;top:2px;font:600 11px monospace;color:#fff;background:#000a;padding:1px 4px}</style>` + pick.map(([f, t]) => `<figure><img src="data:image/jpeg;base64,${readFileSync(join(dir, f)).toString('base64')}"><figcaption>${t}</figcaption></figure>`).join('')); await page.waitForTimeout(150); writeFileSync(join(dir, 'sheet.jpg'), await page.screenshot({ type: 'jpeg', quality: 86, timeout: 120000 })); await page.close()
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(60 / opt.every), '-pattern_type', 'glob', '-i', join(dir, '[0-9]*.jpg'), '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(dir, 'film.mp4')])
}
// one line for each blow that met something: the limb that came closest in the picture of the contact, how far it was from the body then and in the freeze, the deepest it ever got, and how far the head of the other one went
function read(j, lines) {
  const list = []; lines.forEach((l, i) => { for (const e of l.heard || []) { if (e.move === 'shot') { list.push(`${j.name.padEnd(30)} ${e.name.padEnd(5)} shot`); continue }
    const limb = Object.entries(l.tips).sort((a, b) => a[1][0] - b[1][0])[0][0], stop = []; for (let k = i; k < lines.length && (k === i || lines[k - 1].stop > 0); k++) stop.push(lines[k].tips[limb][0]); const near = lines.slice(Math.max(0, i - 3), i + 14), d = near.map((x) => x.tips[limb][0]), go = near.map((x) => Math.hypot(x.head[0] - lines[Math.max(0, i - 1)].head[0], x.head[1] - lines[Math.max(0, i - 1)].head[1]))
    list.push(`${j.name.padEnd(30)} ${e.name.padEnd(5)} ${String(e.move).padEnd(4)} ${limb.padEnd(5)} on ${l.tips[limb][1].padEnd(6)} contact ${String(l.tips[limb][0]).padStart(6)} cm | freeze ${String(Math.min(...stop)).padStart(6)} to ${String(Math.max(...stop)).padStart(5)} | deepest ${String(Math.min(...d)).padStart(6)} | trunks ${String(Math.max(...near.map((x) => x.trunk))).padStart(5)} | head moved ${String(Math.round(Math.max(...go) * 100)).padStart(3)} cm`) } }); if (!list.length) list.push(`${j.name.padEnd(30)} met nothing`); return list
}
await Promise.all(Array.from({ length: Math.min(opt.parts, jobs.length) }, worker)); await server.close(); told.sort().forEach((t) => console.log(t)); writeFileSync(join(out, 'blows.txt'), told.join('\n') + '\n'); console.log('all done', since()); process.exit(0)
