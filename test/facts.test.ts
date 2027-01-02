import type { Move } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { FIGHTERS } from '../src/sim/moves.ts'
import { basics, lessons, moveList, says, WHO } from '../src/ui/facts.ts'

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
