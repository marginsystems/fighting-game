import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { createAI, LEVELS } from '../src/game/ai.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import { duel } from './duel.ts'

function setup(who: string, level: number, seed: number) {
  const m = new Match(who === 'sable' ? 'mako' : 'sable', who, { send() {} })
  m.start()
  m.fight()
  const [player, cpu] = m.f,
    ai = createAI({ level, seed })
  return { m, player, cpu, ai, read: () => ai.read(cpu, player, m) }
}

test('one defensive input per impact stays stable through hitstop and stun', () => {
  for (const who of ['mako', 'sable'])
    for (let level = 1; level <= 5; level++) {
      const { m, cpu, read } = setup(who, level, 41)
      cpu.go('hit', { crouched: true, stun: 16 })
      m.stop = 9
      const held = read()
      assert.ok(!held || held === (IN.R | IN.D))
      while (cpu.state === 'hit') {
        const key = read()
        assert.equal(key, held)
        m.step(0, key)
      }
      assert.equal(cpu.tap, 0)
    }
})

test('late rivals leave space between throws even after a dash or a jump', () => {
  for (const who of ['mako', 'sable'])
    for (const level of [4, 5]) {
      let tries = 0
      for (let seed = 1; seed <= 6; seed++) {
        let last = -Infinity,
          seen = -1
        duel(
          { who: who === 'sable' ? 'mako' : 'sable', play: () => 0 },
          { who, level, seed },
          {
            rules: { rounds: 1, scenes: CINEMA_RECORDED },
            watch(m) {
              const f = m.f[1]
              if (!f.def?.grab || f.count === seen) return
              assert.ok(
                m.tick - last >= present(LEVELS[level]).calm,
                `${who} attempted grabs ${m.tick - last} steps apart`,
              )
              seen = f.count
              last = m.tick
              tries++
            },
          },
        )
      }
      assert.ok(tries >= 3, `${who} still uses throws`)
    }
})

test('rivals chase a deficit late and respect the same health fractions as the clock', () => {
  for (const who of ['mako', 'sable']) {
    function passive(level: number, health: number, seconds: number, sudden = false) {
      let n = 0
      for (let seed = 1; seed <= 128; seed++) {
        const { m, cpu, player, read, ai } = setup(who, level, seed)
        m.time = seconds * 60
        m.sudden = sudden
        cpu.max = 600
        cpu.hp = 600 * health
        player.hp = player.max * 0.75
        read()
        if (['wait', 'hover', 'back'].includes(ai.plan)) n++
      }
      return n
    }
    const behind = passive(5, 0.6, 1),
      ahead = passive(5, 0.9, 1)
    assert.ok(ahead > behind + 14, `${who}: ${ahead} vs ${behind}`)
    assert.equal(passive(5, 0.75, 1), passive(5, 0.9, 60))
    assert.equal(passive(5, 0.9, 1, true), passive(5, 0.6, 1, true))
    assert.equal(passive(1, 0.9, 1), passive(1, 0.6, 1))
  }
})

test('a repeated standing guard draws more lows than a repeated crouching guard', () => {
  for (const who of ['mako', 'sable']) {
    function lows(crouched: boolean) {
      let n = 0
      for (let seed = 1; seed <= 96; seed++) {
        const { ai, cpu, player, read } = setup(who, 5, seed)
        cpu.x = 0.6
        player.x = -0.6
        cpu.go('cinema')
        for (let i = 0; i < 6; i++) {
          player.go('guard', { crouched })
          for (let t = 0; t < 20; t++) read()
        }
        player.go('idle', { crouched: false })
        for (let t = 0; t < 26; t++) read()
        cpu.go('idle')
        read()
        if (['strikedA', 'strikedB'].includes(ai.plan)) n++
      }
      return n
    }
    const high = lows(false),
      low = lows(true)
    assert.ok(high > low + 15, `${who}: ${high} vs ${low}`)
  }
})
