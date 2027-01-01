import { isMesh } from '../src/geometry.ts'
import type { Mesh } from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register } from 'node:module'

register(
  'data:text/javascript,' +
    encodeURIComponent(
      `import { readFileSync } from 'node:fs'; export async function load(url, context, next) { return url.endsWith('.json') ? { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(new URL(url), 'utf8') } : next(url, context) }`,
    ),
)
const { createCrowd } = await import('../src/stage/crowd.ts')

const build = async (o: Parameters<typeof createCrowd>[0]) => {
  const was = globalThis.fetch
  globalThis.fetch = (url) => {
    const file = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
    return Promise.resolve(
      new Response(readFileSync(new URL(`../public/stage/${file.split('/').pop()}`, import.meta.url))),
    )
  }
  try {
    return await createCrowd(o)
  } finally {
    globalThis.fetch = was
  }
}
const kinds = (crowd: Awaited<ReturnType<typeof createCrowd>>) => {
  const all: Record<string, Mesh[]> = {}
  crowd.group.traverse((m) => {
    if (isMesh(m) && m.name.startsWith('crowd ')) (all[m.name] ||= []).push(m)
  })
  return all
}

test('every worker of the crowd is drawn exactly once, row by row from near to far, and the rows share their corners', async () => {
  const crowd = await build({ quality: 'high' }),
    all = kinds(crowd),
    seen = Object.values(all)
      .flat()
      .flatMap((m) => [...m.geometry.attributes.who.array])
  assert.ok(crowd.people.length > 30)
  assert.deepEqual(
    seen.sort((a, b) => a - b),
    crowd.people.map((_, i) => i),
  )
  let most = 0
  for (const [name, list] of Object.entries(all)) {
    most = Math.max(most, list.length)
    if (name.endsWith(' near')) assert.equal(list.length, 1)
    list.forEach((m, k) => {
      const z = [...m.geometry.attributes.who.array].map((i) => crowd.people[i].z)
      if (!name.endsWith(' near'))
        assert.deepEqual(
          z,
          [...z].sort((a, b) => b - a),
        )
      assert.equal(m.geometry.attributes.position, list[0].geometry.attributes.position)
      assert.equal(m.geometry.index, list[0].geometry.index)
      if (k) assert.ok(list[k - 1].renderOrder < m.renderOrder)
    })
  }
  assert.equal(most, 3)
  crowd.dispose()
})

test('a touch device draws each kind of worker once and leaves the order alone', async () => {
  const crowd = await build({ quality: 'low', sort: false }),
    all = Object.values(kinds(crowd))
  assert.ok(all.length > 2 && all.every((l) => l.length === 1 && l[0].renderOrder === 0))
  crowd.dispose()
})
