// Renders sound without anybody listening: a demo match, or moments from dev/audio.js, as wav files.
//   node tools/audio/render.mjs out/match.wav                        60 seconds, seed 1
//   node tools/audio/render.mjs out/match.wav --seed 3 --seconds 90 --cast sable,mako
//   node tools/audio/render.mjs out/ --moments all                   every moment of the check page, each as a file
//   node tools/audio/render.mjs out/hits.wav --only hits,body        only these groups
//   node tools/audio/render.mjs out/shrine.wav --stage shrine         with the sounds of the Shrine
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2), out = args[0], opt = { seed: 1, seconds: 60, cast: 'sable,mako', moments: '', only: '', port: 5261, beds: 1, stage: '' }
for (let i = 1; i < args.length; i += 2) { const k = args[i].replace(/^--/, ''); opt[k] = typeof opt[k] === 'number' ? +args[i + 1] : args[i + 1] }
const server = await createServer({ server: { port: opt.port, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { include: ['three'] } }); await server.listen()
const { chromium } = await import('playwright-core'), browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME || undefined, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), page = await browser.newPage(); let bad = 0
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 600)) } }); page.on('pageerror', (e) => { bad++; console.log('[pageerror]', String(e.stack || e).slice(0, 900)) })
await page.goto(`http://localhost:${server.config.server.port}/dev/audio.html${opt.stage && '?stage=' + opt.stage}`); await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 60000 }); await page.evaluate(() => window.ready)
const text = `async (raw) => { const b = new Uint8Array(raw); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }`
const keep = (file, data) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(data, 'base64')); console.log('wrote', file) }, only = opt.only ? opt.only.split(',') : null
if (opt.moments) {
  for (const name of await page.evaluate(() => Object.keys(window.moments))) {
    if (opt.moments !== 'all' && !name.includes(opt.moments)) continue
    keep(join(out, name.replace(/\W+/g, '_') + '.wav'), await page.evaluate(`(async () => { const list = window.moments[${JSON.stringify(name)}].map(([ms, name, data]) => ({ t: .2 + ms / 1000, name, data })); return (${text})(toWav(await renderTape(list, { seconds: list.at(-1).t + 3, beds: false, only: ${JSON.stringify(only)} }))) })()`))
  }
} else keep(out, await page.evaluate(`(async () => (${text})(await renderMatch(${opt.seed}, { seconds: ${opt.seconds}, cast: ${JSON.stringify(opt.cast.split(','))}, beds: ${!!opt.beds}, only: ${JSON.stringify(only)}, log: window.tape = [] })))()`))
if (!opt.moments) { const tape = await page.evaluate(() => window.tape); writeFileSync(out.replace(/\.wav$/, '') + '.json', JSON.stringify(tape)); console.log(tape.length, 'events') }
await browser.close(); await server.close(); process.exit(bad ? 1 : 0)
