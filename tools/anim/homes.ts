// @ts-nocheck
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'

const [port = 5296, only = 'sable,mako,vesper,flint,wren,bram', some = ''] = process.argv.slice(2),
  FILE = 'src/anim/mocap/home.ts'
const OWN = ['vesper dA']
const server = await createServer({
  server: { port: +port, strictPort: true, hmr: false, watch: null },
  logLevel: 'silent',
})
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.BROWSER, args: ['--mute-audio'] }),
  page = await browser.newPage({ viewport: { width: 320, height: 180 } })
page.setDefaultTimeout(600000)
page.on('pageerror', (e) => console.log('[error]', String(e.stack || e).slice(0, 400)))
await page.goto(`http://localhost:${port}/dev/cinema.html?still&muted&quality=low`)
await page.waitForFunction(() => window.ready !== undefined)
await page.evaluate(() => window.ready)
await page.evaluate(() => import('/dev/homes.ts'))
await page.evaluate(() => import('/dev/blow_check.ts'))
const { HOME } = await import(process.cwd() + '/' + FILE),
  table = { ...HOME }
for (const who of only.split(',')) {
  const ids = await page.evaluate(async (who) => {
      ;(await world.preparePair([who, who === 'sable' ? 'mako' : 'sable']))()
      const a = world.cast[0].anim
      return Object.keys(a.clips).filter(
        (id) => a.clips[id].strikes?.length && !a.clips[id].recover && !id.startsWith('j'),
      )
    }, who),
    mine = some ? table[who] || {} : {}
  for (const id of ids) {
    if (OWN.includes(`${who} ${id}`) || (some && !some.split(',').includes(id))) continue
    const rules = await page.evaluate(
      async ([who, id]) => {
        const { FIGHTERS } = await import('/src/sim/moves.ts'),
          [key, d] = Object.entries(FIGHTERS[who].moves).find(([, d]) => d.clip === id && d.hits?.length) || []
        if (!d) return {}
        const high = []
        if (d.leap || d.rise) {
          await blow.begin({ who, foe: who === 'sable' ? 'mako' : 'sable', gap: 3.4, keys: [key.replace('+', '')] })
          for (let i = 0; i < 90; i++) {
            blow.step(false)
            const f = game.match.f[0]
            if (f.state === 'attack' && f.move === id) high[Math.round(f.f)] = +Math.max(0, f.y).toFixed(3)
          }
        }
        return { last: d.hits.at(-1).to, high: [...high].map((y) => y || 0) }
      },
      [who, id],
    )
    const r = await page.evaluate(
      ([id, rules]) => {
        const a = world.cast[0].anim
        return ['idle', 'crouchIdle'].map((stance) => homes(a, id, stance, null, rules))
      },
      [id, rules],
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
    if (good[0] || good[1]) mine[id] = good
  }
  table[who] = mine
}
await browser.close()
await server.close()
const head = readFileSync(FILE, 'utf8').split('export const HOME')[0]
writeFileSync(
  FILE,
  `${head}export const HOME = {\n${Object.entries(table)
    .map(
      ([who, list]) =>
        `  ${who}: { ${Object.entries(list)
          .map(([id, ways]) => `${/^\w+$/.test(id) ? id : `'${id}'`}: ${JSON.stringify(ways).replace(/,/g, ', ')}`)
          .join(', ')} },`,
    )
    .join('\n')}\n}\n`,
)
