// Many fights at the same time: each job on a thread of its own
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { share, wins } from './duel.js'
import { won } from './mashers.js'

// job: 'share' { level, n, free } or 'wins' { who, level, n }, see duel.js, 'won' { list } of cells, see mashers.js
const JOBS = { share: (d) => share(d.level, d.n, d), wins, won: (d) => d.list.map(won) }
export function apart(job, data) { const w = new Worker(new URL(import.meta.url), { workerData: { job, ...data } }), all = new Promise((done, fail) => { w.once('message', done); w.once('error', fail) }); all.catch(() => {}); return all }          // whoever waits for it hears about a mistake
if (!isMainThread && workerData?.job) parentPort.postMessage(JOBS[workerData.job](workerData))
