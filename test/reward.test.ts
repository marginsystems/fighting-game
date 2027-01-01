import { present } from './present.ts'
import type { RewardAd } from '../src/game/reward.ts'
import type { PlayReport, RewardEvent } from '../src/game/play-log.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { titleReward, group } from '../src/game/reward.ts'
import { playLog } from '../src/game/play-log.ts'

function menu(store = new Map<string, string>(), muted = false) {
  const events: RewardEvent[] = [],
    audio = {
      muted,
      setMuted(value: boolean) {
        this.muted = value
      },
    }
  let ad: RewardAd | undefined
  const m = {
    get ad() {
      return ad
    },
    state: '',
    events,
    store,
    audio,
    visible: true,
    plays: 0,
    grants: 0,
    calls: 0,
    locked: false,
  }
  const reward = titleReward({
    eligible: () => m.visible,
    audio,
    storage: () => ({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }),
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
    load() {
      m.calls++
      return Promise.resolve((options) => {
        ad = options
      })
    },
  })
  const offer = async () => {
    await present(reward).tap()
    present(ad).beforeReward(() => {
      m.plays++
      present(ad).beforeAd()
    })
  }
  return Object.assign(m, { reward, offer })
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
  assert.equal(present(m.ad).type, 'reward')
  assert.equal(m.plays, 0)
  present(m.ad).adViewed()
  assert.equal(m.grants, 0)
  await present(m.reward).tap()
  await present(m.reward).tap()
  assert.equal(m.plays, 1)
  assert.ok(m.locked && m.audio.muted)
  present(m.ad).adViewed()
  present(m.ad).adViewed()
  present(m.ad).afterAd()
  present(m.ad).adBreakDone()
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
  await present(m.reward).tap()
  present(m.ad).adDismissed()
  present(m.ad).adViewed()
  present(m.ad).afterAd()
  present(m.ad).adBreakDone()
  await present(m.reward).tap()
  assert.equal(m.plays, 1)
  assert.ok(!m.locked && m.audio.muted)
  assert.deepEqual(m.events, ['offer', 'start'])
  const next = menu(m.store)
  assert.equal(next.grants, 0)
  assert.equal(next.reward, null)
})

test('leaving during load or after an offer invalidates callbacks even on returning', async () => {
  const m = menu()
  const loading = present(m.reward).tap()
  m.visible = false
  present(m.reward).cancel()
  await loading
  assert.equal(Object.hasOwn(m, 'ad') && m.ad !== undefined, false)
  m.visible = true
  await m.offer()
  const old = present(m.ad)
  m.visible = false
  present(m.reward).cancel()
  await present(m.reward).tap()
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
  await present(m.reward).tap()
  present(m.ad).adBreakDone({ breakStatus: 'noAdPreloaded' })
  present(m.ad).beforeReward(() => m.plays++)
  present(m.ad).adViewed()
  assert.deepEqual(m.events, [])
  assert.equal(m.store.size, 0)
  assert.equal(m.locked, false)
  assert.equal(
    titleReward({
      eligible: () => true,
      audio: m.audio,
      draw() {},
      lock() {},
      grant() {},
      record() {},
      storage() {
        throw Error('blocked')
      },
    }),
    null,
  )
})

test('playtime excludes menus, pauses, demos, entrances, replay and the ad', () => {
  const visits: PlayReport[] = [],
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
  assert.deepEqual(present(visits.at(-1)).n, { active: 8, starts: 1, views: 1, offers: 1, claims: 1 })
  assert.equal(present(visits.at(-1)).s, 35)
})
