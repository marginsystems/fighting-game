import type { Move } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { FIGHTERS } from '../src/sim/moves.ts'
import { createEvents } from '../src/events.ts'
import { frameData, keysOf } from '../src/sim/frames.ts'
import { IN } from '../src/sim/limits.ts'
import { Match } from '../src/sim/match.ts'
import { basics, lessons, moveList, says, verdict, WHO } from '../src/ui/facts.ts'

const blows = (m: Move) => [...m.hits, ...m.shots],
  first = (who: string) =>
    Object.entries(FIGHTERS[who].moves).filter(([id, m]) => (m.special || m.super) && !id.endsWith('+'))

test('every skill of every fighter says what it does, and only what is true', () => {
  for (const who of WHO)
    for (const [id, m] of first(who)) {
      const text = says(who, id),
        at = `${who} ${id}: ${text}`
      assert.ok(text, at)
      assert.ok(text.length <= 34, `${at} fits its column`)
      if (/crouching block/.test(text))
        assert.ok(
          m.hits.some((h) => h.level === 'over'),
          at,
        )
      if (/standing block/.test(text))
        assert.ok(
          blows(m).some((h) => h.level === 'low'),
          at,
        )
      if (/grabs/i.test(text)) assert.ok(m.grab, at)
      if (/Throws them up/.test(text))
        assert.ok(
          blows(m).some((h) => h.launch),
          at,
        )
      if (/to the wall/.test(text))
        assert.ok(
          blows(m).some((h) => h.wall),
          at,
        )
      if (/^Flies/.test(text)) assert.ok(m.shots.length && !m.hits.length, at)
      if (/Walks through/.test(text)) assert.ok(m.armor, at)
      if (/^Iron falls/.test(text)) assert.ok(m.drops, at)
    }
})

test('the version with fire speaks only where it does something else, a plain blow never does', () => {
  for (const who of WHO)
    for (const [id, m] of Object.entries(FIGHTERS[who].moves)) {
      if (id.endsWith('+')) assert.notEqual(says(who, id) || null, says(who, id.slice(0, -1)), `${who} ${id}`)
      else if (!m.special && !m.super) assert.equal(says(who, id), '', `${who} ${id}`)
    }
  assert.equal(says('sable', 'nothing'), '')
})

test('a new player reads how to block and to throw before anything else', () => {
  for (const who of WHO) {
    const names = basics(who).map(([name]) => name)
    assert.deepEqual(names.slice(0, 3), ['Block', 'Throw', 'String'])
    assert.equal(new Set(names).size, names.length)
  }
})

test('no move is lost on the way into the list', () => {
  for (const who of WHO) {
    const ids = moveList(who).flatMap(([, rows]) => rows.map((r) => r.id))
    assert.equal(new Set(ids).size, ids.length)
    for (const id of [
      'S',
      'bS',
      'fS',
      'dS',
      'jS',
      'T',
      'A',
      'B',
      'C',
      'fC',
      'G',
      'fG',
      'dA',
      'dB',
      'dC',
      'jA',
      'jB',
      'jC',
    ])
      assert.equal(ids.includes(id), !!FIGHTERS[who].moves[id], `${who} ${id}`)
  }
})

test('the lessons play every listed move of the chosen fighters once, in small steps', () => {
  const listed = WHO.flatMap((who) => moveList(who).flatMap(([, moves]) => moves)).length
  assert.equal([...lessons(WHO)].length, listed)
  assert.equal([...lessons([])].length, 0)
})

test('the sentence about a blocked move is true in the fight', () => {
  const said = { safe: 0, risky: 0, struck: 0 }
  for (const who of WHO)
    for (const foe of WHO)
      for (const id of who === foe ? [] : ['A', 'B', 'C', 'dA', 'dB', 'dC', 'S', 'fS']) {
        const d = FIGHTERS[who].moves[id] && frameData(who, id),
          v = d && verdict(d, foe)
        if (!v?.line.startsWith('Blocked')) continue
        const back = answered(who, foe, id, d.level === 'low')
        if (back === null) continue
        if (v.good) assert.equal(back, false, `${who} ${id} against ${foe}: ${v.line}`)
        said[v.good ? 'safe' : 'risky']++
        if (back) said.struck++
      }
  assert.ok(said.safe > 50 && said.risky > 50, JSON.stringify(said))
  assert.ok(said.struck > said.risky / 2, JSON.stringify(said))
  assert.equal(verdict(frameData('sable', 'G')).line, 'Goes through every block')
  assert.equal(verdict({ block: 3 }).line, 'Blocked: you act first')
  assert.equal(verdict({ block: null }).line, '')
})

function answered(who: string, foe: string, id: string, low: boolean) {
  let blocked = -1,
    struck = false,
    seen = false
  for (const gap of [0.8, 1]) {
    const events = createEvents(),
      m = new Match(who, foe, events, { training: true }),
      [p, q] = m.f
    let t = 0
    blocked = -1
    events.on('block', (e) => {
      if (e.side === 1) blocked = t
      seen ||= e.side === 1
    })
    events.on('hit', (e) => {
      struck ||= e.side === 0 && blocked >= 0
    })
    m.start()
    m.fight()
    p.x = p.prevX = -gap / 2
    q.x = q.prevX = gap / 2
    for (; t < 150 && !struck; t++) {
      const guard = IN.R | (low ? IN.D : 0),
        strike = q.free && m.tick % 2 ? IN.A : 0
      m.step(t < 2 ? keysOf(id) : t > 8 ? IN.L : 0, blocked < 0 ? guard : strike)
    }
  }
  return seen ? struck : null
}
