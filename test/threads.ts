// @ts-nocheck
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { share, wins } from './duel.ts'
import { won } from './mashers.ts'

const JOBS = { share: (d) => share(d.level, d.n, d), wins, won: (d) => d.list.map(won) }
export function apart(job, data) {
  const w = new Worker(new URL(import.meta.url), { workerData: { job, ...data } }),
    all = new Promise((done, fail) => {
      w.once('message', done)
      w.once('error', fail)
    })
  all.catch(() => {})
  return all
}
if (!isMainThread && workerData?.job) parentPort.postMessage(JOBS[workerData.job](workerData))
