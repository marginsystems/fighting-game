// Many fights at the same time: each job on a thread of its own
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { share, wins } from './duel.js'

// job: 'share' { level, n, free } or 'wins' { who, level, n }, see duel.js
export function apart(job, data) { const w = new Worker(new URL(import.meta.url), { workerData: { job, ...data } }), all = new Promise((done, fail) => { w.once('message', done); w.once('error', fail) }); all.catch(() => {}); return all }          // whoever waits for it hears about a mistake
if (!isMainThread && workerData?.job) parentPort.postMessage(workerData.job === 'wins' ? wins(workerData) : share(workerData.level, workerData.n, workerData))
