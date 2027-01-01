// @ts-nocheck
import { loadActor } from '../src/fighter/mixamo.ts'
import { pack, unpack } from '../src/anim/mocap/pack.ts'

const log = (t) => {
    document.getElementById('log').textContent += t + '\n'
  },
  text = Object.values(
    import.meta.glob(['../src/cinema/recorded*.ts', '../src/anim/mocap/*.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).join('\n'),
  words = new Set([...text.matchAll(/'([a-zA-Z0-9_]+)'/g)].map((m) => m[1])),
  full = await (await fetch('/raw/full.json')).json()
for (const [who, own] of Object.entries(full.fighters)) {
  const a = await loadActor('/raw/' + own.file, own),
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
window.done = true
