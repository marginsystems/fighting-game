import { isMainThread, parentPort, workerData } from 'node:worker_threads'
import { isList, isRecord, finite } from '../src/data.ts'
import { share, wins } from './duel.ts'
import { won } from './mashers.ts'
import type { Cell } from './duel.ts'

function cell(c: unknown): c is Cell {
  return (
    isRecord(c) &&
    typeof c.who === 'string' &&
    typeof c.hand === 'string' &&
    finite(c.rung) &&
    finite(c.n) &&
    (c.from === undefined || finite(c.from)) &&
    (c.foe === undefined || typeof c.foe === 'string') &&
    (c.alert === undefined || typeof c.alert === 'boolean') &&
    (c.free === undefined || typeof c.free === 'boolean') &&
    (c.mirror === undefined || typeof c.mirror === 'boolean')
  )
}

function play(data: unknown) {
  if (isRecord(data)) {
    if (data.job === 'won' && isList(data.list) && data.list.every(cell)) return data.list.map(won)
    const { level, n, who, style, from, free } = data
    if (finite(level) && finite(n)) {
      if (data.job === 'wins' && typeof who === 'string') return wins({ level, n, who })
      if (
        data.job === 'share' &&
        (style === undefined || typeof style === 'string') &&
        (from === undefined || finite(from)) &&
        (free === undefined || typeof free === 'boolean')
      )
        return share(level, n, { style, from, free })
    }
  }
  throw new TypeError('Invalid duel worker request')
}
if (!isMainThread && isRecord(workerData) && workerData.job) parentPort?.postMessage(play(workerData))
