import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium, type Browser } from 'playwright-core'
import { HOME } from '../../src/anim/mocap/home.ts'
import { FIGHTERS } from '../../src/sim/moves.ts'
import type { RecoveryRules } from '../../dev/homes.ts'
import { format, resolveConfig } from 'prettier'

const [port = 5296, only = 'sable,mako,vesper,flint,wren,bram', some = ''] = process.argv.slice(2),
  FILE = 'src/anim/mocap/home.ts'
const OWN = ['vesper dA']
const server = await createServer({
  server: { port: +port, strictPort: true, hmr: false, watch: null },
  logLevel: 'silent',
})
const table = { ...HOME }
let browser: Browser | undefined
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.BROWSER, args: ['--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  page.setDefaultTimeout(600000)
  page.on('pageerror', (e) => console.log('[error]', String(e.stack || e).slice(0, 400)))
  await page.goto(`http://localhost:${port}/dev/cinema.html?still&muted&quality=low`)
  await page.waitForFunction(() => window.ready !== undefined)
  await page.evaluate(() => window.ready)
  for (const source of ['/dev/homes.ts', '/dev/blow_check.ts'])
    await page.evaluate(async (url) => {
      await import(url)
    }, source)
  for (const who of only.split(',')) {
    const ids = await page.evaluate(async (who) => {
        const { world } = window
        if (!(await world.preparePair([who, who === 'sable' ? 'mako' : 'sable']))())
          throw new Error('Pair change interrupted')
        const performer = world.cast[0]
        if (!performer.mocap) throw new Error('Missing recordings for ' + who)
        const a = performer.anim
        return Object.keys(a.clips).filter(
          (id) => a.clips[id].strikes?.length && !a.clips[id].recover && !id.startsWith('j'),
        )
      }, who),
      mine: (typeof HOME)[string] = some ? { ...table[who] } : {}
    for (const id of ids) {
      if (OWN.includes(`${who} ${id}`) || (some && !some.split(',').includes(id))) continue
      const rules: RecoveryRules = {}
      const move = Object.entries(FIGHTERS[who].moves).find(([, d]) => d.clip === id && d.hits.length)
      if (move) {
        const [key, d] = move
        rules.last = d.hits[d.hits.length - 1].to
        if (d.leap || d.rise)
          rules.high = await page.evaluate(
            async ({ who, id, key }) => {
              const { blow, game } = window
              const high: number[] = []
              await blow.begin({ who, foe: who === 'sable' ? 'mako' : 'sable', gap: 3.4, keys: [key.replace('+', '')] })
              for (let i = 0; i < 90; i++) {
                blow.step(false)
                const f = game.match.f[0]
                if (f.state === 'attack' && f.move === id) high[Math.round(f.f)] = +Math.max(0, f.y).toFixed(3)
              }
              return [...high].map((y) => y || 0)
            },
            { who, id, key },
          )
      }
      const r = await page.evaluate(
        ({ id, rules }) => {
          const h = window.world.cast[0]
          if (!h.mocap) throw new Error('Missing recorded fighter')
          return ['idle', 'crouchIdle'].map((stance) => window.homes(h.anim, id, stance, null, rules))
        },
        { id, rules },
      )
      if (!r[0]) continue
      for (const x of r)
        if (x)
          console.log(
            who.padEnd(7),
            id.padEnd(5),
            x.stance.padEnd(11),
            'faults',
            String(x.was).padStart(6),
            '->',
            String(x.cost).padStart(6),
            ' over at',
            x.first,
            'ends',
            x.end,
            ' way',
            x.way.join(' '),
          )
      const good = r.map((x) => (x && x.cost < x.was - 1 ? x.way : null))
      delete mine[id]
      if (good[0] || good[1]) mine[id] = [good[0], good[1]]
    }
    table[who] = mine
  }
} finally {
  try {
    await browser?.close()
  } finally {
    await server.close()
  }
}
const head = readFileSync(FILE, 'utf8').split('export const HOME')[0]
const source = head + 'export const HOME: Record<string,Returns> = ' + JSON.stringify(table)
writeFileSync(FILE, await format(source, { ...(await resolveConfig(FILE)), filepath: FILE }))
