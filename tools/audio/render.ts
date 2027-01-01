import type { TapedEvent } from '../../src/events.ts'
import { parseOptions } from '../options.ts'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2),
  out = args[0],
  opt = { seed: 1, seconds: 60, cast: 'sable,mako', moments: '', only: '', port: 5261, beds: 1, stage: '' }
parseOptions(args.slice(1), opt)
const server = await createServer({
  server: { port: opt.port, hmr: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { include: ['three'] },
})
try {
  await server.listen()
  const { chromium } = await import('playwright-core'),
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROME || undefined,
      args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    })
  try {
    const page = await browser.newPage()
    let bad = 0
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) {
        bad++
        console.log(`[${m.type()}]`, m.text().slice(0, 600))
      }
    })
    page.on('pageerror', (e) => {
      bad++
      console.log('[pageerror]', String(e.stack || e).slice(0, 900))
    })
    await page.goto(`http://localhost:${server.config.server.port}/dev/audio.html${opt.stage && '?stage=' + opt.stage}`)
    await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 60000 })
    await page.evaluate(() => window.ready)
    const render = (name: string | null, only: string[] | null) =>
      page.evaluate(
        async ({ name, only, opt }) => {
          const tape: TapedEvent[] = []
          const raw =
            name === null
              ? await window.renderMatch(opt.seed, {
                  seconds: opt.seconds,
                  cast: opt.cast.split(','),
                  beds: !!opt.beds,
                  only,
                  log: tape,
                })
              : await window.renderMoment(name, only)
          const bytes = new Uint8Array(raw)
          let value = ''
          for (let i = 0; i < bytes.length; i += 32768) value += String.fromCharCode(...bytes.subarray(i, i + 32768))
          return { wav: btoa(value), tape }
        },
        { name, only, opt },
      )
    const keep = (file: string, data: string) => {
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, Buffer.from(data, 'base64'))
        console.log('wrote', file)
      },
      only = opt.only ? opt.only.split(',') : null
    if (opt.moments) {
      for (const name of await page.evaluate(() => Object.keys(window.moments))) {
        if (opt.moments !== 'all' && !name.includes(opt.moments)) continue
        keep(join(out, name.replace(/\W+/g, '_') + '.wav'), (await render(name, only)).wav)
      }
    } else {
      const { tape, wav } = await render(null, only)
      keep(out, wav)
      writeFileSync(out.replace(/\.wav$/, '') + '.json', JSON.stringify(tape))
      console.log(tape.length, 'events')
    }
    process.exitCode = bad ? 1 : 0
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
