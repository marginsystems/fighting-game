import { element, canvasOf } from './page.ts'
import { createFirst } from '../src/ui/first.ts'

const q = new URLSearchParams(location.search),
  first = createFirst(element('first')),
  wait = (ms: number) => new Promise<void>((go) => setTimeout(go, ms))
Object.assign(window, { first })
const [{ paint }, THREE, { createUI }] = await Promise.all([
  import('./backdrop.ts'),
  import('three'),
  import('../src/ui/index.ts'),
])
const view = canvasOf(),
  still = document.createElement('canvas'),
  W = innerWidth,
  H = innerHeight
paint(view, W, H)
if (!q.has('bare')) {
  paint(still, W, H)
  const scene = document.querySelector('.f-scene')
  if (!(scene instanceof HTMLElement)) throw new Error('Missing loading scene')
  scene.style.backgroundImage = `url(${still.toDataURL('image/jpeg', 0.9)})`
}
const ui = createUI(element('ui')),
  manager = new THREE.LoadingManager(),
  files = 14,
  all = (Number(q.get('time')) || 5) * 1000
first.count(manager, { files, to: 0.8 })
const report = Object.assign(window, { ui, reports: 0, again: 0 })
const old = manager.onProgress
manager.onProgress = (...a) => {
  report.reports++
  old?.(...a)
}
const load = async (i: number) => {
  manager.itemStart('file ' + i)
  if (q.has('hold') && i > 4) return new Promise<never>(() => {})
  await wait(all * ((i + 1) / files) ** 1.6)
  if (q.has('fail') && i === 8) {
    first.fail('A file did not arrive.', () => {
      report.again++
    })
    return new Promise<never>(() => {})
  }
  manager.itemEnd('file ' + i)
}
const loaded = (async () => {
  await Promise.all(Array.from({ length: files }, (_, i) => load(i)))
  const t = performance.now()
  await ui.warm()
  Object.assign(window, { warmed: performance.now() - t })
  first.at(1)
  await first.done(() => {
    Object.assign(window, { begun: performance.now() })
    ui.title({ best: 7 })
  })
  Object.assign(window, { gone: performance.now() })
})()
Object.assign(window, { loaded })
