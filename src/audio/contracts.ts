import type { EventMap, EventName } from '../events.ts'

interface Extensions {
  cinema: { clock?: (seconds: number) => number }
  finisher: { recorded?: boolean }
  hit: { look?: string }
  block: { look?: string }
  parry: { look?: string; kind?: EventMap['hit']['kind'] }
}

export type AudioEvents = {
  [K in EventName]: K extends keyof Extensions ? EventMap[K] & Extensions[K] : EventMap[K]
}
export type SoundEvent = { [K in EventName]: [name: K, data: AudioEvents[K], t: number] }[EventName]
export type Handlers = { [K in EventName]?: (data: AudioEvents[K], t: number) => void }
