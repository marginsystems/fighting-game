import { element } from './page.ts'
import { isRecord, finite } from '../src/data.ts'
import { loadActor } from '../src/fighter/mixamo.ts'
import { pack, unpack } from '../src/anim/mocap/pack.ts'

const log = (t: string) => {
    element('log').textContent += t + '\n'
  },
  text = Object.values(
    import.meta.glob(['../src/cinema/recorded*.ts', '../src/anim/mocap/*.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).join('\n'),
  words = new Set([...text.matchAll(/'([a-zA-Z0-9_]+)'/g)].map((m) => m[1])),
  full: unknown = await (await fetch('/raw/full.json')).json()
if (!isRecord(full) || !isRecord(full.fighters)) throw new Error('Invalid fighter manifest')
for (const [who, own] of Object.entries(full.fighters)) {
  if (!isRecord(own) || typeof own.file !== 'string' || (own.tall !== undefined && !finite(own.tall)))
    throw new Error('Invalid fighter ' + who)
  const a = await loadActor('/raw/' + own.file, { tall: own.tall }),
    joints = a.bones.map((b) => b.name),
    names = Object.keys(a.takes).filter((n) => words.has(n) || (/^[av]_/.test(n) && words.has(n.slice(2)))),
    bin = pack(a.takes, joints, names),
    back = unpack(bin.buffer, a.bones)
  let worst = 0
  for (const n of names)
    for (let i = 0; i < back[n].q.length; i++) worst = Math.max(worst, Math.abs(back[n].q[i] - a.takes[n].q[i]))
  const r = await fetch(`http://localhost:5299/${who}-takes.bin`, { method: 'POST', body: bin }).catch((e) => ({
    status: String(e),
  }))
  log(
    `${who}: ${names.length} of ${Object.keys(a.takes).length} takes, ${(bin.length / 1e6).toFixed(2)} MB, worst difference ${worst.toFixed(5)}, written ${r.status}`,
  )
  log(names.join(' '))
}
await fetch('http://localhost:5299/done', { method: 'POST' }).catch(() => {})
Object.assign(window, { done: true })
