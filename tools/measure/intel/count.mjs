// What a picture of the fight costs on a chip from Intel, without one: dots that are worked out x what Intel's own compiler makes of the program that does it. See README.md. First: bash tools/measure/intel/build.sh
//   node tools/measure/intel/count.mjs --at middle,right,lastlight@92 --out after.json --before before.json
// Options: --at places of dev/speed.js, --query 'quality=low' (more of the address), --size 1440x810, --cards 0x9a49,0x5917, --rows 25, --dir /tmp/intel-count, --port 5260, --out file, --before file (an older --out, for the difference)
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const opt = { at: 'middle', query: 'quality=high', size: '1440x810', cards: '0x9a49,0x5917', rows: '25', dir: '/tmp/intel-count', port: '5260', out: '', before: '' }, args = process.argv.slice(2)
for (let i = 0; i < args.length; i += 2) { const k = args[i].replace(/^--/, ''); if (!(k in opt) || args[i + 1] === undefined) throw new Error(`unknown option ${args[i]}`); opt[k] = args[i + 1] }
const cards = opt.cards.split(','), NAMES = { '0x9a49': 'Iris Xe', '0x5917': 'UHD 620' }; if (!existsSync(join(opt.dir, 'shim.so'))) throw new Error('first: bash tools/measure/intel/build.sh ' + opt.dir)

// ---- the page: which program works out how many dots. The game leaves out parts of the bodies in the mirror only after it has drawn and measured each of them once (src/view/unseen.js): known() lets that happen before the count. Older versions of the game do not have that file and need nothing
const server = await createServer({ cacheDir: `node_modules/.vite-${opt.port}`, server: { port: +opt.port, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { include: ['three'], entries: ['index.html'] } }); await server.listen()
const { chromium } = await import('playwright-core'), browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME || undefined, channel: process.env.CHROME ? undefined : 'chromium', args: ['--mute-audio', ...(process.platform === 'linux' ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] : [])] })
const [width, height] = opt.size.split('x').map(Number), page = await browser.newPage({ viewport: { width, height } }); page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.addInitScript({ path: fileURLToPath(new URL('./census.js', import.meta.url)) }); await page.goto(`http://localhost:${server.config.server.port}/index.html?still&muted&${opt.query}`, { timeout: 200000 })
await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 200000, polling: 200 }); await page.evaluate(() => window.ready); await page.evaluate(() => import('/dev/speed.js'))
await page.evaluate((there) => { let done = !there; window.known = async () => { const m = !done && await import('/src/view/unseen.js'), { gl, scene, post: { optics: o } } = world, floor = []; done = true; if (!m) return; scene.traverse((x) => { if (x.name.startsWith('static__floor') && x.visible) floor.push(x) }); for (const x of floor) x.visible = false; for (let i = 0; i < 45; i++) { gl.setRenderTarget(o.mirror); m.unseen(scene, o.eye, () => gl.render(scene, o.eye)) } for (const x of floor) x.visible = true; gl.setRenderTarget(null) } }, existsSync(join(server.config.root, 'src/view/unseen.js')))
console.log(`the game stands after ${Math.round(performance.now() / 1000)} s`); const places = {}; for (const at of opt.at.split(',')) places[at] = await page.evaluate(async (at) => { await speed.go(at); await known(); return { size: speed.size(), now: census.take(), best: census.take({ best: true }) } }, at)
const shaders = await page.evaluate(() => census.shaders()); await browser.close(); await server.close()

// ---- the compiler: what each of them is made of. The driver writes one line for each width it managed (8 or 16 dots at a time)
const work = mkdtempSync(join(tmpdir(), 'pairs-')), used = new Set(Object.values(places).flatMap((p) => p.now.map((d) => d.prog))), list = shaders.filter((s) => used.has(s.id)).sort((a, b) => b.frag.length - a.frag.length), made = {}, bad = new Set()
for (const s of list) { writeFileSync(join(work, s.id + '.vert'), s.vert); writeFileSync(join(work, s.id + '.frag'), s.frag) }
const compile = (card, some) => new Promise((done, broken) => {
  const c = spawn(join(opt.dir, 'compile'), some.flatMap((s) => ['.vert', '.frag'].map((e) => join(work, s.id + e))), { env: { ...process.env, LD_PRELOAD: join(opt.dir, 'shim.so'), INTEL_STUB_GPU_DEVICE_ID: card, INTEL_DEBUG: 'fs,vs', MESA_SHADER_CACHE_DISABLE: 'true' } }); let left = '', at = null, kind = '', said = ''
  c.stderr.on('data', (d) => { const lines = (left + d).split('\n'); left = lines.pop(); for (const l of lines) { let m; if (/^@@ failed/.test(l)) { said = l; at = null; console.log(l); if ((m = /(\d+)\.(frag|vert)$/.exec(l))) bad.add(m[1]) } else if ((m = /^@@ .*?(\d+)\.frag/.exec(l))) at = made[card][m[1]] ||= { fs: [], vs: [] }; else if (/^Native code for/.test(l)) kind = /fragment/.test(l) ? 'fs' : 'vs'; else if (at && (m = /^SIMD(\d+) shader: (\d+) inst.*? (\d+) cycles\. (\d+):(\d+) spills:fills, (\d+) sends/.exec(l))) at[kind].push({ wide: +m[1], inst: +m[2], cycles: +m[3], spills: +m[4], fills: +m[5], reads: +m[6] }) } }); c.on('error', broken); c.on('close', (code, signal) => (code || signal ? broken(new Error(`the compiler for ${card} stopped (${signal || code}) ${said}`)) : done()))
})
const lanes = Math.max(1, Math.min(6, availableParallelism())); for (const card of cards) { made[card] = {}; await Promise.all(Array.from({ length: lanes }, (_, k) => compile(card, list.filter((_, i) => i % lanes === k)))) } rmSync(work, { recursive: true })
for (const card of cards) { const none = list.filter((s) => bad.has(String(s.id)) || !made[card][s.id]?.fs.length); if (none.length) throw new Error(`no answer from the compiler for ${card}: ${none.map((s) => s.name + ' ' + s.id).join(', ')}`) }          // a program that is missing would look as if it cost nothing
// of two widths the chip takes the one that needs less for a dot
const pick = (card, id) => (made[card][id]?.fs || []).reduce((a, b) => (!a || b.cycles / b.wide < a.cycles / a.wide ? b : a), null) || { wide: 8, inst: 0, cycles: 0, reads: 0 }

// ---- the bill. inst: millions of instructions, each for 8 or 16 dots, the way the chip works them off. cycles: how long threads take for it, millions
const M = (v) => (v / 1e6).toFixed(v < 1e8 ? 1 : 0), sum = (rows) => rows.reduce((a, r) => { for (const k in r) a[k] = (a[k] || 0) + r[k]; return a }, {})
// two pictures need not have the same draws (a part of a body may lie outside of the second), so each one looks for itself in the other: the same part with the same program, counted from the first
const named = (draws) => { const n = {}; return draws.map((d) => { const k = `${d.pass} | ${d.part} | ${d.prog}`; n[k] = (n[k] || 0) + 1; return `${k} | ${n[k]}` }) }
const bill = (draws, best) => { const mine = named(draws), other = new Map(named(best).map((k, i) => [k, best[i].run])); return draws.map((d, i) => { const r = { draws: 1, tris: Math.round(d.tris), front: d.front, seen: d.seen, run: d.run, least: other.get(mine[i]) ?? d.run, reads: d.off ? 0 : d.run * pick(cards[0], d.prog).reads }; for (const c of cards) { const p = pick(c, d.prog); r[`inst ${c}`] = d.off ? 0 : d.run * p.inst / p.wide; r[`cycles ${c}`] = d.off ? 0 : d.run * p.cycles / p.wide } return [d, r] }) }
const report = { size: opt.size, query: opt.query, programs: { count: shaders.length, characters: shaders.reduce((s, p) => s + p.vert.length + p.frag.length, 0) }, places: {}, made: Object.fromEntries(list.map((s) => [s.name + ' ' + s.id, Object.fromEntries(cards.map((c) => [c, pick(c, s.id)]))])) }, old = opt.before ? JSON.parse(readFileSync(opt.before)) : null
console.log(`${shaders.length} programs, ${(report.programs.characters / 1e6).toFixed(2)} million characters${old ? ` (before: ${old.programs.count}, ${(old.programs.characters / 1e6).toFixed(2)})` : ''}`)
for (const [at, { size, now, best }] of Object.entries(places)) {
  const rows = bill(now, best), by = (key) => { const g = {}; for (const [d, r] of rows) (g[key(d)] ||= []).push(r); return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, sum(v)])) }, passes = by((d) => d.pass), parts = by((d) => `${d.pass} | ${d.part}`); report.places[at] = { size, passes, parts }; passes.all = sum(Object.values(passes))
  console.log(`\n${at}, ${size.join(' x ')}`)
  for (const [title, set, was, n] of [['pass', passes, old?.places[at]?.passes, 99], ['part', parts, old?.places[at]?.parts, +opt.rows]]) {
    console.log(`${title.padEnd(40)} draws    tris     seen      run  at best${cards.map((c) => `   inst  cycles on ${NAMES[c] || c}`.padEnd(29)).join('')}${was ? '  cycles before' : ''}`)
    for (const [k, r] of Object.entries(set).sort((a, b) => b[1][`cycles ${cards[0]}`] - a[1][`cycles ${cards[0]}`]).slice(0, n)) console.log(`${k.slice(0, 40).padEnd(40)} ${String(r.draws).padStart(5)} ${String(r.tris).padStart(7)} ${String(r.seen).padStart(8)} ${String(r.run).padStart(8)} ${String(r.least).padStart(8)}${cards.map((c) => `${M(r[`inst ${c}`]).padStart(7)} ${M(r[`cycles ${c}`]).padStart(7)}`.padEnd(29)).join('')}${was ? '  ' + cards.map((c) => (was[k] ? M(was[k][`cycles ${c}`]) : '-').padStart(7)).join(' ') : ''}`)
  }
}
if (opt.out) writeFileSync(opt.out, JSON.stringify(report, null, 1))
process.exit(0)
