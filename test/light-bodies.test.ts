import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchFighter } from '../src/fighter/cast.ts'
import { bodyFile } from '../src/fighter/roster.ts'

test('phones fetch the light body and computers the full one', async (t) => {
  const asked: string[] = [],
    manifest = {
      fighters: {
        mako: { file: 'mako.glb', light: 'light/mako.glb', takes: 'mako.bin' },
        sable: { file: 'sable.glb' },
      },
    }
  t.mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url.split('local/')[1])
    return Promise.resolve(url.endsWith('manifest.json') ? Response.json(manifest) : new Response('x'))
  })
  await fetchFighter('mako', 'low')
  await fetchFighter('sable', 'low')
  assert.deepEqual(asked, ['manifest.json', 'light/mako.glb', 'mako.bin', 'sable.glb'])
  await fetchFighter('mako', 'high')
  assert.deepEqual(asked.slice(4), ['mako.glb'])
  assert.equal(bodyFile(manifest.fighters.mako, 'low'), 'light/mako.glb')
  assert.equal(bodyFile(manifest.fighters.mako, 'high'), 'mako.glb')
})
