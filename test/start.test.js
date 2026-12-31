// What a player has to load before the title. Everything that is imported at the top of a file comes along, so one small helper from the wrong file can bring megabytes with it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..'), HEAD = /(?:^|\n)\s*(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?['"](\.[^'"]+)['"]/g
function start(file) {
  const seen = new Map(), todo = [[resolve(ROOT, file), null]]
  while (todo.length) { const [f, by] = todo.pop(); if (seen.has(f) || !existsSync(f)) continue; seen.set(f, by); if (/\.(m?js|ts)$/.test(f)) for (const [, to] of readFileSync(f, 'utf8').matchAll(HEAD)) todo.push([resolve(dirname(f), to.split('?')[0]), f]) }
  return seen
}
const way = (seen, f) => { const l = []; for (; f; f = seen.get(f)) l.unshift(relative(ROOT, f)); return l.join(' > ') }

test('the title does not wait for data that only one fighter needs', () => {
  const seen = start('src/main.js'), files = [...seen.keys()]; assert.ok(files.length > 60 && files.some((f) => f.endsWith('src/view/world.js')), `${files.length} files found`)
  const large = files.filter((f) => statSync(f).size > 200000); assert.deepEqual(large.map((f) => way(seen, f)), [], 'too large for the start, load it with import() where it is needed')
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 4e6)
})
