import type { Battle } from './flow-battle.ts'
import type { FlowOptions } from './contracts.ts'
import type { FlowState } from './flow-state.ts'
import type { Passed } from '../ui/contracts.ts'
import { FIGHTERS, FREE, STYLE } from '../sim/moves.ts'
import { against } from './ladder.ts'
import { createLesson, lessonsFor } from './lessons.ts'

interface SchoolSteps {
  hush: () => void
  arrived: () => void
  tellComing: (ids: string[]) => void
  prepare: (ids: string[], done: () => void, from: string) => void
}
interface FightSchool {
  forget(): void
  menu(passed?: Passed | null): void
  start(id: string): void
  resume(watch?: boolean): void
}

export function createSchool(
  { game, ui, input, memory, boxes }: FlowOptions,
  state: FlowState,
  { begin, drill, hints, shut }: Pick<Battle, 'begin' | 'drill' | 'hints' | 'shut'>,
  { hush, arrived, tellComing, prepare }: SchoolSteps,
): FightSchool {
  const { data } = memory,
    { visit, roster } = game
  const pair = () => [data.who, against(data.who, 0, roster)]
  const topics = (asked = '') => {
    const people = game.free ? FREE : FIGHTERS,
      [who, rival] = pair().map((id) => (people[id] ? id : STYLE[id]))
    return lessonsFor(who, rival, [asked, ...data.skills].includes('dodge'))
  }
  function forget() {
    state.lesson = null
    ui.coach?.(null)
  }
  function menu(passed: Passed | null = null) {
    hush()
    ++state.turn
    ++state.loading
    state.coming = null
    arrived()
    state.place = 'school'
    input.active = false
    game.paused = true
    hints.on = false
    boxes.on = false
    drill.start(game.match.f[0], 'off')
    ui.touch?.show?.(false)
    ui.training?.(false)
    ui.hud?.show?.(false)
    ui.coach?.(null)
    visit?.mark('school')
    ui.school?.({
      lessons: topics(),
      passed,
      cleared: data.skills,
      applied: data.applied,
      resume: !!state.lesson,
      ladder: !!state.run,
      who: data.who,
    })
  }
  function pass(result: Passed) {
    if (!data.skills.includes(result.id)) {
      data.skills.push(result.id)
      memory.save()
    }
    state.lesson = null
    menu(result)
  }
  function start(id: string) {
    if (state.place !== 'school' || !topics(id).some((topic) => topic.id === id)) return
    const ids = pair()
    tellComing(ids)
    prepare(
      ids,
      () => {
        state.pair = ids
        state.mode = 'school'
        begin('school', { rules: { training: true, rounds: 1e9, finishers: false } })
        state.lesson = createLesson(id, game.match, {
          label: (a) => input.label(0, a, input.deviceFor?.(0)),
          show: (d) => ui.coach?.(d),
          held: (labels) => ui.held?.(labels),
          visit,
          watch: !data.skills.includes(id),
          done: pass,
        })
      },
      'school',
    )
  }
  function resume(watch = false) {
    if (!state.lesson || state.place !== 'school') return
    ++state.loading
    arrived()
    shut()
    state.place = 'fight'
    game.paused = false
    input.active = true
    ui.touch?.show?.(true)
    if (watch) state.lesson.again()
    state.lesson.refresh()
  }
  return { forget, menu, start, resume }
}
