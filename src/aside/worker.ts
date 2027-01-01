import type { Asked } from './index.ts'
import { distances } from './distances.ts'
import { press } from './press.ts'

function run(task: Asked['task']): Float32Array {
  if (task[0] === 'press') {
    const steps = press(task[1])
    while (!steps.next().done);
    return task[1].p
  }
  const [, ...given] = task
  return distances(...given)
}

addEventListener('message', ({ data }: MessageEvent<Asked>) => {
  const { id, task } = data
  try {
    const made = run(task)
    postMessage({ id, made }, { transfer: [made.buffer] })
  } catch (e) {
    postMessage({ id, error: String(e) })
  }
})
postMessage({ id: 0 })
