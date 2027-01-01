import type { CastMember, RecordedMember } from '../src/fighter/cast.ts'
import { clamp, type Vec3 } from '../src/math.ts'
import type { GameInput, GameUI, GameAudio } from '../src/game/contracts.ts'
import { DEFAULT_KEYS } from '../src/game/keys.ts'

export function recorded(h: CastMember): RecordedMember {
  if (!h.mocap) throw new Error(h.id + ' is not a recorded fighter')
  return h
}
export function where(h: CastMember, bone: string, offset?: number[]): Vec3 {
  const p = h.body.where(bone, offset)
  if (!p) throw new Error(h.id + ' has no ' + bone)
  return p
}
export function element(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing #' + id)
  return node
}
export function canvasOf(id = 'view'): HTMLCanvasElement {
  const node = element(id)
  if (!(node instanceof HTMLCanvasElement)) throw new Error('Expected canvas #' + id)
  return node
}
export function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('Canvas 2D unavailable')
  return pen
}
export function report(error: unknown): void {
  console.error(error)
}
export function controls(held: number[] = []): GameInput {
  return {
    active: true,
    together: false,
    device: 'keys',
    deviceFor: () => 'keys',
    read: (i) => held[i] ?? 0,
    label: () => '',
    keys: (i) => DEFAULT_KEYS[i] ?? DEFAULT_KEYS[0],
    touch() {},
    change: () => false,
    clear() {},
  }
}
export function hiddenUI(): GameUI {
  return {
    open: null,
    lobby() {},
    result() {},
    versus: Object.assign(() => Promise.resolve(true), { skip() {} }),
    hud: { show() {}, set() {}, combo() {} },
  }
}
export const silent: GameAudio = { muted: true }
export function immediate<T>(job: () => T): Promise<T> {
  return new Promise<T>((resolve) => resolve(job()))
}
export function shortcut(job: (() => unknown) | undefined): void {
  if (job) immediate(job).catch(report)
}

export function frameSeconds(now: number, last: number): number {
  return clamp((now - last) / 1000, 0, 0.05)
}
