import { Worker } from 'node:worker_threads'
import { isList, finite } from '../src/data.ts'
import type { share, wins, Cell } from './duel.ts'

type Share = { level: number; n: number } & NonNullable<Parameters<typeof share>[2]>
type Wins = Parameters<typeof wins>[0]
type Series = { list: Cell[] }

export function startWorker(url: URL, workerData: object): Worker {
  const worker = new Worker(url, { workerData, stdout: true, stderr: true })
  for (const [source, target] of [
    [worker.stdout, process.stdout],
    [worker.stderr, process.stderr],
  ] as const) {
    source.on('error', (error) => worker.emit('error', error))
    source.on('data', (chunk: Buffer) => {
      source.pause()
      target.write(chunk, (error) => {
        if (error) source.destroy(error)
        else source.resume()
      })
    })
  }
  return worker
}

export function apart(job: 'share', data: Share): Promise<number>
export function apart(job: 'wins', data: Wins): Promise<number>
export function apart(job: 'won', data: Series): Promise<number[]>
export function apart(...[job, data]: ['share', Share] | ['wins', Wins] | ['won', Series]): Promise<number | number[]> {
  const worker = startWorker(new URL('./duel-worker.ts', import.meta.url), { job, ...data })
  return new Promise((done, fail) => {
    worker.once('message', (answer: unknown) => {
      if (job === 'won') {
        if (isList(answer) && answer.every(finite)) return done(answer)
      } else if (finite(answer)) return done(answer)
      fail(new Error('Unexpected duel worker result'))
    })
    worker.once('error', fail)
    worker.once('exit', (code) => fail(new Error('Duel worker exited without a result (' + code + ')')))
  })
}
