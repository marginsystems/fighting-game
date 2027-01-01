import type { Answer, Asked } from './index.ts'
import { distances } from './distances.ts'
import { press, type Press } from './press.ts'

const JOBS = {
  distances,
  press(job: Press): Float32Array {
    const steps = press(job)
    while (!steps.next().done);
    return job.p
  },
}
export type Jobs = typeof JOBS

const answer = (a: Answer, made?: Float32Array) => postMessage(a, { transfer: made ? [made.buffer] : [] })

addEventListener('message', ({ data }: MessageEvent<Asked>) => {
  const { id } = data
  try {
    const made =
      data.job === 'press'
        ? JOBS.press(...(data as Asked<'press'>).given)
        : JOBS.distances(...(data as Asked<'distances'>).given)
    answer({ id, made }, made)
  } catch (e) {
    answer({ id, error: String(e) })
  }
})
answer({ id: 0 })
