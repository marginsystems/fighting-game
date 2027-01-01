import assert from 'node:assert/strict'
import type { GameSocket } from '../src/game/online.ts'
import { isRecord } from '../src/data.ts'
import { present } from './present.ts'

interface Link {
  packets: Record<string, unknown>[]
  readonly socket: GameSocket
  connect: () => Promise<{ socket: GameSocket; ticket: string }>
  open: () => void
  receive: (msg: unknown) => void
}
export function connection(ticket: string): Link {
  const packets: Record<string, unknown>[] = []
  let socket: GameSocket | undefined
  return {
    packets,
    get socket() {
      return present(socket)
    },
    connect() {
      socket = {
        readyState: 1,
        send(raw: string) {
          const data: unknown = JSON.parse(raw)
          assert.ok(isRecord(data))
          packets.push(data)
        },
        close() {
          Object.assign(this, { readyState: 3 })
        },
      }
      return Promise.resolve({ socket, ticket })
    },
    open() {
      present(socket?.onopen)(new Event('open'))
    },
    receive(msg: unknown) {
      present(socket?.onmessage)(new MessageEvent('message', { data: JSON.stringify(msg) }))
    },
  }
}
