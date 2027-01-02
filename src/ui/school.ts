import type { Act, School } from './contracts.ts'
import type { Item } from './controls.ts'
import type { Nav } from './nav.ts'
import type { Sheet } from './sheet.ts'
import { nextLesson } from '../game/lessons.ts'
import { list, words } from './controls.ts'
import { el } from './dom.ts'
import { NAME } from './facts.ts'
import { scrollbar } from './moves.ts'
import { rowOf } from './rows.ts'

interface SchoolOptions {
  nav: Nav
  act: Act
  active: (screen: Sheet) => boolean
}
type Told = Item & { why: string }
const LIST = 'All lessons'

export function schoolScreen(s: Sheet, { nav, act, active }: SchoolOptions): Sheet {
  const title = el('h2.big', 'Fight school'),
    progress = words('mastery', ''),
    why = words('reason', ''),
    roll = el('div.scroll'),
    bar = scrollbar(roll)
  why.box.setAttribute('role', 'status')
  s.box.append(el('div.col', title, progress.box, el('div.rolls', roll, bar.box), why.box))
  s.put(title)
  s.put(progress.box)
  s.put(why.box)
  s.came = s.fit = () => bar.look()
  let data: School = {}

  function draw(label: string, items: readonly (Told | false | null | undefined)[], onBack: () => void, from = '') {
    const rows = items.filter((item) => !!item),
      focus = rowOf(rows, from)
    s.list = list({ label, role: 'menu', nav, items: rows, onBack, focus, moved: () => bar.look() })
    why.set(rows[focus].why)
    s.list.rows.forEach((row, i) => row.box.addEventListener('focusin', () => why.set(rows[i].why)))
    roll.replaceChildren(s.list.box)
    if (active(s)) s.list.enter()
    bar.look()
  }
  const counted = () => {
    const { lessons = [], cleared = [] } = data
    return `${lessons.filter((topic) => cleared.includes(topic.id)).length} of ${lessons.length}`
  }
  function all(focus = '') {
    const { lessons = [], cleared = [], applied = [] } = data
    progress.set(counted() + ' passed')
    draw(
      'Lessons',
      lessons.map(({ id, name, why }) => ({
        text: name,
        why,
        note: applied.includes(id) ? 'Used in a fight' : cleared.includes(id) ? 'Passed' : '',
        go: () => act('lesson', { id }),
      })),
      () => menu(LIST),
      lessons.find((topic) => topic.id === focus)?.name,
    )
  }
  function menu(from = '') {
    const { lessons = [], cleared = [], resume, passed, ladder, who } = data
    const back = () => act(resume ? 'resumeDrill' : ladder ? 'continueFight' : 'title')
    const next = nextLesson(lessons, cleared, passed?.id),
      done = lessons.find((topic) => topic.id === passed?.id)
    progress.set(
      done && passed
        ? `${done.name} passed in ${passed.attempts} tries`
        : `${who ? NAME(who) + ' · ' : ''}${counted()} passed`,
    )
    draw(
      'Fight school',
      [
        resume && { text: 'Resume lesson', go: back, why: 'Return to this attempt.' },
        resume && { text: 'Show me again', go: () => act('watchLesson'), why: 'Watch it once, then it is your turn.' },
        next && {
          text: cleared.length ? 'Next lesson' : 'First lesson',
          note: next.name,
          why: next.why,
          go: () => act('lesson', { id: next.id }),
        },
        {
          text: LIST,
          note: counted(),
          why: 'Pick any lesson. Three right and it is passed.',
          go: () => all(next?.id),
        },
        passed &&
          !ladder && {
            text: 'Try it in a fight',
            go: () => act('applyLesson'),
            why: 'Start a solo fight with ' + NAME(who ?? '') + '. Use the skill once to earn a mark here.',
          },
        ladder
          ? { text: 'Continue run', go: () => act('continueFight'), why: 'Return to the ladder at the same rung.' }
          : {
              text: 'Free training',
              go: () => act('freePractice'),
              why: 'Practise combos or set up a training partner.',
            },
        !ladder && {
          text: 'Change fighter',
          go: () => act('changeStudent'),
          why: 'Every fighter has one lesson of their own.',
        },
        {
          text: 'Main menu',
          go: () => act('title'),
          why: ladder ? 'Leave the run. Your lessons stay marked.' : 'Return to the title.',
        },
      ],
      back,
      from,
    )
  }
  s.fill = (told: School = {}) => {
    data = told
    menu()
  }
  return s
}
