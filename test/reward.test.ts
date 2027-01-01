// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { titleReward, group } from '../src/game/reward.ts'
import { playLog } from '../src/game/play-log.ts'

function menu(store = new Map(), muted = false) {
  const events = [],
    audio = {
      muted,
      setMuted(value) {
        this.muted = value
      },
    }
  const m = { events, store, audio, visible: true, plays: 0, grants: 0, calls: 0, locked: false }
  m.reward = titleReward({
    eligible: () => m.visible,
    audio,
    storage: () => ({ getItem: (key) => store.get(key), setItem: (key, value) => store.set(key, value) }),
    grant() {
      m.grants++
    },
    record(event) {
      events.push(event)
    },
    lock(on) {
      m.locked = on
    },
    draw(state) {
      m.state = state
    },
    async load() {
      m.calls++
      return (options) => {
        m.ad = options
      }
    },
  })
  m.offer = async () => {
    await m.reward.tap()
    m.ad.beforeReward(() => {
      m.plays++
      m.ad.beforeAd()
    })
  }
  return m
}

test('only the isolated test frame and loopback can enable mock ads', () => {
  for (const url of [
    'https://play.openwebarcade.com/?h5=test',
    'https://example.org/?h5=test',
    'https://last-rites-h5.openwebarcade.com/?h5=live',
  ])
    assert.equal(group(new URL(url)), 'h5-off')
  assert.equal(group(new URL('https://last-rites-h5.openwebarcade.com/?h5=test')), 'h5-test')
  assert.equal(group(new URL('http://localhost:9876/?h5=control')), 'h5-control')
})

test('the menu loads nothing until asked, and a prepared reward still needs a tap', async () => {
  const m = menu()
  assert.equal(m.calls, 0)
  await m.offer()
  assert.equal(m.ad.type, 'reward')
  assert.equal(m.plays, 0)
  m.ad.adViewed()
  assert.equal(m.grants, 0)
  m.reward.tap()
  m.reward.tap()
  assert.equal(m.plays, 1)
  assert.ok(m.locked && m.audio.muted)
  m.ad.adViewed()
  m.ad.adViewed()
  m.ad.afterAd()
  m.ad.adBreakDone()
  assert.equal(m.grants, 1)
  assert.deepEqual(m.events, ['offer', 'start', 'view', 'claim'])
  assert.equal(m.locked, false)
  assert.equal(m.audio.muted, false)
  const next = menu(m.store)
  assert.equal(next.grants, 1)
  assert.equal(next.reward, null)
  assert.deepEqual(next.events, [])
})

test('dismissal uses the only slot, preserves mute and never grants a reward', async () => {
  const m = menu(new Map(), true)
  await m.offer()
  m.reward.tap()
  m.ad.adDismissed()
  m.ad.adViewed()
  m.ad.afterAd()
  m.ad.adBreakDone()
  m.reward.tap()
  assert.equal(m.plays, 1)
  assert.ok(!m.locked && m.audio.muted)
  assert.deepEqual(m.events, ['offer', 'start'])
  const next = menu(m.store)
  assert.equal(next.grants, 0)
  assert.equal(next.reward, null)
})

test('leaving during load or after an offer invalidates callbacks even on returning', async () => {
  const m = menu()
  const loading = m.reward.tap()
  m.visible = false
  m.reward.cancel()
  await loading
  assert.equal(m.ad, undefined)
  m.visible = true
  await m.offer()
  const old = m.ad
  m.visible = false
  m.reward.cancel()
  m.reward.tap()
  m.visible = true
  old.beforeReward(() => m.plays++)
  old.beforeAd()
  old.adViewed()
  old.afterAd()
  assert.equal(m.plays + m.grants, 0)
  assert.equal(m.store.size, 0)
  assert.equal(m.locked, false)
})

test('no fill cannot grant or reserve a slot, storage denial hides the option', async () => {
  const m = menu()
  await m.reward.tap()
  m.ad.adBreakDone({ breakStatus: 'noAdPreloaded' })
  m.ad.beforeReward(() => m.plays++)
  m.ad.adViewed()
  assert.deepEqual(m.events, [])
  assert.equal(m.store.size, 0)
  assert.equal(m.locked, false)
  assert.equal(
    titleReward({
      storage() {
        throw Error('blocked')
      },
    }),
    null,
  )
})

test('playtime excludes menus, pauses, demos, entrances, replay and the ad', () => {
  const visits = [],
    log = playLog('h5-test', (e) => visits.push(e.log))
  const game = { flow: { playing: false }, match: { phase: 'fight' }, intro: true }
  log.frame(4, game, 'title')
  log.record('offer')
  log.record('start')
  log.record('view')
  log.record('claim')
  game.flow.playing = true
  log.frame(5, game, null)
  log.frame(14, { ...game, paused: true }, 'pause')
  log.frame(2, { ...game, match: { phase: 'off' } }, null)
  log.frame(3, { ...game, flow: { playing: true, player: {} } }, null)
  log.frame(4, game, 'online')
  log.frame(3, game, null)
  assert.equal(visits[0].n.active, 0)
  assert.deepEqual(visits.at(-1).n, { active: 8, starts: 1, views: 1, offers: 1, claims: 1 })
  assert.equal(visits.at(-1).s, 35)
})
