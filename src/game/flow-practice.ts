import type { Battle } from './flow-battle.ts'
import type { FlowOptions } from './contracts.ts'
import type { FlowState } from './flow-state.ts'
import { NAME as name } from '../names.ts'
import { EDGE, IN } from '../sim/limits.ts'
import { present } from './flow-state.ts'
import { choose } from './practice.ts'
import type { createPartner } from './training.ts'

interface PracticeSteps {
  partner: ReturnType<typeof createPartner>
  resume: () => void
  tell: () => void
  outline: (on: boolean) => void
}
interface Practice {
  partner: PracticeSteps['partner']
  apply(): void
  set(name: string, value: unknown): void
  record(): void
  finish(): void
  remind(): void
  reset(keys?: number): void
  meet(): void
  inputs(a: number, b: number): [number, number]
}
const ARM = 1.3

export function createPractice(
  { game, ui, input, memory }: FlowOptions,
  state: FlowState,
  { training, hints, practise }: Pick<Battle, 'training' | 'hints' | 'practise'>,
  { partner, resume, tell, outline }: PracticeSteps,
): Practice {
  let recording = false,
    held = 0
  const here = () => state.kind === 'training'
  const say = (text: string, seconds?: number) => present(() => ui.toast?.(text, seconds))
  function apply() {
    partner.does = training.dummy
    partner.guard = training.guard
    outline(here() && training.boxes)
    if (!here()) return
    game.match.heals = training.refill
    game.match.full = training.meter
  }
  function set(what: string, value: unknown) {
    if (!choose(training, what, value)) return
    memory.save()
    partner.again()
    apply()
    if (what === 'drill' && here()) {
      hints.on = false
      practise()
    }
  }
  function reset(keys = 0) {
    const m = game.match
    if (!here() || m.phase !== 'fight' || m.cinema) return
    const meters = m.f.map((f) => f.meter)
    m.start()
    m.fight()
    m.f.forEach((f, i) => {
      f.meter = meters[i]
      if (keys & IN.L) f.x = f.prevX = -EDGE + i * ARM
      else if (keys & IN.R) f.x = f.prevX = EDGE - (1 - i) * ARM
    })
    partner.again()
  }
  function record() {
    if (!here()) return
    if (state.place === 'pause') resume()
    partner.erase()
    reset()
    recording = true
    const glass = input.device === 'touch',
      stop = glass ? 'Pause to stop' : `[${input.device === 'pad' ? 'View' : 'Space'}] stops`
    say(`Recording. You move ${name(game.match.f[1].kit)}. ${stop}`, glass ? 2.6 : 60)
  }
  function finish() {
    if (!recording) return
    recording = false
    const moved = partner.tape.some((keys) => keys)
    say(moved ? 'Saved. Now it plays again and again' : 'Nothing recorded', 2.4)
    if (!moved) return partner.erase()
    set('dummy', 'replay')
    tell()
    reset()
  }
  return {
    partner,
    apply,
    set,
    record,
    finish,
    remind() {
      if (here() && partner.does === 'replay' && !partner.tape.length && !recording)
        say('Nothing recorded yet. Choose Record partner', 2.6)
    },
    reset,
    meet() {
      if (!here() || state.place !== 'fight' || game.paused) return
      if (recording) finish()
      else reset(held)
    },
    inputs(a, b) {
      held = a
      if (!recording) return [a, b]
      if (!here()) recording = false
      else if (game.match.phase !== 'fight' || !partner.record(a, game.match.f[1].face)) finish()
      return [0, recording ? a : 0]
    },
  }
}
