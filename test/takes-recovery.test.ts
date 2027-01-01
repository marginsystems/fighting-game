import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/anim/mocap/player.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import type { FighterState } from '../src/sim/types.ts'
import type { TestContext } from 'node:test'
import type { TakeState } from '../src/anim/mocap/choose.ts'
import type { Take, Takes } from '../src/anim/mocap/types.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import { HOME } from '../src/anim/mocap/home.ts'
import { body, bones, take, danced, fixture, cue, joint, thigh, lastItem } from './take-fixtures.ts'

test('a floor bounce holds the landing pose until another blow restarts the flight', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    h = { anim: new Player(bones, { [idle]: take(40) }, SCORE.mako), clock: 0, cycle: 0 },
    f = fixture({
      who: 'mako',
      d: FIGHTERS.mako,
      count: 4,
      f: 20,
      pf: 19,
      x: 0,
      prevX: 0,
      y: 0.2,
      prevY: 0.2,
      vx: 0,
      vy: -8,
      vy0: 6,
      top: 1.2,
      face: 1,
      lag: 0,
      state: 'float',
      level: 'low',
      kick: false,
    })
  const at = (more: Partial<Fighter>) => {
      Object.assign(f, more)
      f.prevY = f.y
      f.f++
      return choose(h, f, 1, 1, f).t
    },
    seen = [at({ y: 0.1 }), at({ y: 0.02 })]
  assert.ok(seen[1] > 95)
  Object.assign(f, { bounced: true, vy0: 3, top: 0.3 })
  for (const [vy, y] of [
    [3, 0.01],
    [2, 0.12],
    [1, 0.22],
    [0, 0.3],
    [-1, 0.25],
    [-2, 0.14],
    [-3, 0.02],
  ])
    seen.push(at({ vy, y }))
  seen.forEach(
    (v, i) =>
      i &&
      assert.ok(
        v > 85 && Math.abs(v - seen[i - 1]) < 12,
        `it sits up on the way: ${seen.map((v) => v.toFixed(0)).join(',')}`,
      ),
  )
  f.count++
  assert.ok(at({ vy: 5, vy0: 6, y: 0.3, f: 1 }) < 80, 'a fresh hit leaves the last part of the landing animation')
})

function flight(who: string, up: number, take: Take) {
  const player = new Player(
      body,
      {
        [[SCORE[who].idle].flat()[0].take]: take,
        [cue(SCORE[who].float).take]: take,
        [cue(SCORE[who].floatTrip).take]: take,
      },
      SCORE[who],
    ),
    d = FIGHTERS[who],
    g = d.gravity * 0.92,
    h = { who, anim: player, clock: 0, cycle: 0 }
  const f = fixture({
      who,
      d,
      count: 1,
      f: 0,
      pf: 0,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: up,
      vy0: up,
      top: 0,
      face: 1,
      lag: 0,
      juggle: 0,
      state: 'float',
      level: 'mid',
      kick: false,
    }),
    out = []
  player.play({ name: 'idle', t: 0, key: 'idle', df: 1 })
  const stood = player.P[0][1]
  for (let i = 0; i < 200; i++) {
    f.prevY = f.y
    f.vy -= g / 60
    f.y += f.vy / 60
    f.top = Math.max(f.top, f.y)
    f.pf = f.f++
    if (f.y <= 0) break
    const o = choose(h, f, 1, 1, f)
    player.play({ ...o, df: 1 })
    out.push({ o, y: f.y, hips: player.P[0][1], low: Math.min(...player.P.map((q) => q[1])) })
  }
  return { out, stood }
}

test('a body thrown into the air runs through its fall by time, and its hips come down like a thing that falls', (t) => {
  t.mock.method(console, 'warn', () => {})
  for (const who of ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram'])
    for (const up of [2.4, 5, 7]) {
      const { out, stood } = flight(who, up, danced(80, 1)),
        steps = out.slice(1).map((q, i) => q.o.t - out[i].o.t),
        down = steps.slice(Math.ceil(steps.length * 0.55))
      assert.ok(
        Math.min(...steps) >= 0 && Math.max(...down) < 2.2 * Math.min(...down),
        `${who} ${up}: the way down stands still and then races: ${down.map((v) => v.toFixed(1)).join(',')}`,
      )
      const last = lastItem(out).o
      assert.ok(
        last.t > 90 &&
          last.fell !== undefined &&
          last.fell > 0.9 &&
          out[0].o.fell !== undefined &&
          out[0].o.fell < 0.15,
        `${who} ${up}: ends at ${last.t.toFixed(0)}`,
      )
      assert.ok(Math.abs(out[0].hips - stood) < 0.2, `${who} ${up}: the hips leave from where they are`)
      assert.ok(
        out.every((q) => q.low > -0.02),
        `${who} ${up}: sinks into the floor`,
      )
      const speed = out.slice(1).map((q, i) => q.hips - out[i].hips)
      for (let i = 1; i < speed.length; i++)
        assert.ok(
          Math.abs(speed[i] - speed[i - 1]) < 0.05,
          `${who} ${up}: a jerk of ${(speed[i] - speed[i - 1]).toFixed(3)} m in step ${i}`,
        )
    }
})

test('swept off the feet, the body falls and lies down in one recording', (t) => {
  t.mock.method(console, 'warn', () => {})
  for (const who of ['sable', 'mako', 'vesper', 'flint', 'wren', 'bram']) {
    const C = SCORE[who]
    const fall = cue(C.floatTrip),
      down = cue(C.downTrip)
    assert.equal(fall.take, down.take)
    assert.ok(fall.keys && down.keys)
    assert.equal(lastItem(fall.keys)[1], down.keys[0][1], who)
  }
  const player = new Player(bones, { [[SCORE.mako.idle].flat()[0].take]: take(40) }, SCORE.mako),
    f = fixture({
      who: 'mako',
      d: FIGHTERS.mako,
      count: 1,
      f: 3,
      pf: 2,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 2,
      top: 0.2,
      face: 1,
      lag: 0,
      juggle: 0,
      state: 'down',
      level: 'low',
    })
  assert.equal(choose({ anim: player, clock: 0, cycle: 0, fell: 'floatTrip' }, f, 1, 1, f).name, 'downTrip')
  assert.equal(choose({ anim: player, clock: 0, cycle: 0, fell: 'float' }, f, 1, 1, f).name, 'down')
})

test('out of a scene the winner stands, only a jump ends in a landing', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40) }, SCORE.mako),
    f = fixture({
      who: 'mako',
      d: FIGHTERS.mako,
      count: 1,
      f: 3,
      pf: 2,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 4,
      top: 1,
      face: 1,
      lag: 6,
    })
  const next = (h: TakeState, ...states: FighterState[]) => {
      let o
      for (const state of states) {
        f.state = state
        f.count++
        o = choose(h, f, 1, 1, f)
      }
      assert.ok(o)
      return o.name
    },
    one = () => ({ anim: player, clock: 0, cycle: 0 })
  assert.equal(next(one(), 'cinema', 'land'), 'idle')
  assert.equal(next(one(), 'jump', 'land'), 'land')
  assert.equal(next(one(), 'cinema', 'land', 'idle', 'jump', 'land'), 'land')
})

test('the knees go on giving after the rules let go of a landing, and a kick in the air is over before the floor comes', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40), jump_place: take(60) }, SCORE.sable),
    h = { anim: player, clock: 0, cycle: 0 },
    f = fixture({
      who: 'sable',
      d: FIGHTERS.sable,
      count: 1,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      vy0: 4,
      top: 1,
      face: 1,
      lag: 3,
    })
  const at = (state: FighterState, n: number, more: Partial<Fighter> = {}) => {
      if (f.state !== state) f.count++
      Object.assign(f, { state, pf: n - 1, f: n }, more)
      return choose(h, f, 1, 1, f)
    },
    end = player.clips.land.end
  at('jump', 30)
  let last = -1
  for (let n = 1; n <= 3; n++) {
    const o = at('land', n)
    assert.equal(o.name, 'land')
    assert.ok(o.t > last || n === 1)
    last = o.t
  }
  for (let n = 1; last < end - 1; n++) {
    const o = at('idle', n)
    assert.equal(o.name, 'land', `idle ${n}`)
    assert.ok(Math.abs(o.t - last - 1) < 1e-6)
    last = o.t
  }
  assert.equal(at('idle', 30).name, 'idle')
  const down = { y: 0, prevY: 0 },
    up = (state: FighterState) => at(state, 30, { y: 0.3, prevY: 0.4, vy: -4, id: 'jA', move: 'jA' })
  for (const state of ['jump', 'attack'] as const) {
    up(state)
    assert.equal(at('idle', 2, down).name, 'land', 'the landing fell between two pictures')
    up(state)
    assert.equal(at('idle', 5, down).name, 'land')
  }
  up('jump')
  assert.equal(at('idle', 2, { ...down, hard: true }).name, 'landHard')
  f.hard = false
  up('jump')
  at('idle', 2, down)
  assert.equal(at('idle', 30).name, 'idle')
  const def = FIGHTERS.sable.moves.jA,
    done = lastItem(def.hits).to + 2,
    air = { id: 'jA', move: 'jA', vy: -4 }
  at('jump', 5, { y: 0.9, prevY: 0.9 })
  assert.equal(at('attack', done, { ...air, y: 1.2, prevY: 1.2 }).name, 'jA')
  const o = at('attack', done + 1, { ...air, y: 0.2, prevY: 0.2 })
  assert.equal(o.name, 'reach')
  assert.ok(o.t > 0 && o.t < 9)
})

test('who lies on the belly gets up from the belly, if the pack has that take', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    f = fixture({
      who: 'sable',
      d: FIGHTERS.sable,
      count: 1,
      x: 0,
      prevX: 0,
      y: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      face: 1,
      pf: 15,
      f: 16,
      state: 'rise',
    })
  const next = (fell: TakeState['fell'], more: Takes) =>
      choose(
        { anim: new Player(bones, { [idle]: take(40), ...more }, SCORE.sable), clock: 0, cycle: 0, fell },
        f,
        1,
        1,
        f,
      ).name,
    front = { up_stomach: take(259) }
  assert.equal(next('floatSpin', front), 'riseFront')
  assert.equal(next('float', front), 'rise')
  assert.equal(next('floatSpin', {}), 'rise')
})

test('after a throw a body gets up from the side it lies on: head to the other one rolls over the belly, feet to the other one jumps up from the back', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.sable.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40), up_stomach: take(259) }, SCORE.sable)
  const rise = (face: number, head: number, was: FighterState = 'cinema') => {
    const f = fixture({
        who: 'sable',
        d: FIGHTERS.sable,
        count: 1,
        f: 1,
        pf: 0,
        x: 0,
        prevX: 0,
        y: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        face,
        state: 'down',
      }),
      h = {
        who: 'sable',
        anim: player,
        clock: 0,
        cycle: 0,
        was,
        body: { where: (b: string) => [b === 'head' ? head : 0, 0.2, 0] },
      }
    choose(h, f, 1, 1, f)
    Object.assign(f, { state: 'rise', count: 2 })
    return Array.from({ length: 32 }, (_, i) => {
      Object.assign(f, { pf: i, f: i + 1 })
      return choose(h, f, 1, 1, f)
    })
  }
  for (const face of [1, -1]) {
    const roll = rise(face, 0.5 * face),
      end = player.clips.riseFront.end
    assert.ok(roll.every((o) => o.name === 'riseFront'))
    assert.ok(roll[0].blend > 10, 'the roll takes its time')
    assert.equal(roll[5].t, 0, 'first over the shoulder, then up')
    assert.ok(roll[31].t > end * 0.93)
    assert.ok(roll.every((o, i) => !i || (o.t >= roll[i - 1].t && o.t - roll[i - 1].t < 1.5)))
    assert.equal(rise(face, 0.02)[0].name, 'riseFront')
    assert.equal(rise(face, -0.5 * face)[0].name, 'rise')
    assert.equal(rise(face, 0.5 * face, 'float')[0].name, 'rise', 'only after a scene')
  }
})

test('a body that flies into the wall comes upright there, and its hips stay where they hit', (t) => {
  t.mock.method(console, 'warn', () => {})
  const idle = [SCORE.mako.idle].flat()[0].take,
    player = new Player(bones, { [idle]: take(40) }, SCORE.mako)
  const at = (before: FighterState, y: number) => {
    const h = { anim: player, clock: 0, cycle: 0 },
      f = fixture({
        who: 'mako',
        d: FIGHTERS.mako,
        count: 1,
        f: 4,
        pf: 3,
        x: 0,
        prevX: 0,
        y,
        prevY: y,
        vx: 0,
        vy: 0,
        vy0: 4,
        top: 1,
        face: 1,
        state: before,
        level: 'mid',
        heavy: 1,
        stunAll: 20,
      })
    choose(h, f, 1, 1, f)
    Object.assign(f, { state: 'wall', count: 2, f: 1, pf: 0 })
    return choose(h, f, 1, 1, f)
  }
  const flown = at('float', 1)
  assert.equal(flown.name, 'wall')
  assert.ok(flown.blend > 5)
  assert.ok(flown.y !== undefined && Math.abs(flown.y - 0.3) < 1e-9)
  assert.equal(at('float', 0.4).y, 0)
  const stood = at('hit', 0.25)
  assert.ok(stood.blend < 3, 'who stood is at the wall at once')
  assert.equal(stood.y, 0.25)
})

function recovery(t: TestContext, who: string) {
  t.mock.method(console, 'warn', () => {})
  const score = SCORE[who],
    anim = new Player(
      bones,
      {
        [cue(score.idle).take]: take(65),
        up_kip: take(60),
        up_stomach: take(260),
        a_slammer: take(190),
        kick_low: take(40),
      },
      score,
    )
  const h: TakeState & { anim: Player } = { anim, clock: 0, cycle: 0 }
  const f = fixture({
    kit: who,
    d: FIGHTERS[who],
    count: 0,
    x: 0,
    prevX: 0,
    y: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    face: 1,
    walkDir: 1,
    level: 'high',
    stunAll: 16,
  })
  function show(state: FighterState, frame = 1, move: string | null = null, df = 1, id = move) {
    if (f.state !== state || f.move !== move) f.count++
    Object.assign(f, { state, f: frame, pf: frame - 1, move, id })
    const pose = choose(h, f, 1, df, f)
    anim.play({ ...pose, df })
    return pose
  }
  return { h, f, show }
}

test('every blow with a way home leaves its take after its last hit and before the rules let go', () => {
  for (const [who, list] of Object.entries(HOME))
    for (const [clip, ways] of Object.entries(list)) {
      const c = cue(SCORE[who][clip]),
        used = Object.values(FIGHTERS[who].moves).filter((d) => d.clip === clip && d.hits?.length)
      assert.ok(c?.keys, `${who} ${clip} is a clip`)
      assert.equal(ways.length, 2, `${who} ${clip} has a way for standing and for ducking`)
      for (const [at, melt, clock] of ways.filter((w) => w !== null)) {
        assert.ok(at < lastItem(c.keys)[0], `${who} ${clip} leaves at ${at}, its take ends at ${lastItem(c.keys)[0]}`)
        for (const d of used) assert.ok(at > lastItem(d.hits).to, `${who} ${d.id} still hits at ${lastItem(d.hits).to}`)
        assert.ok(melt >= 8 && melt <= 30 && clock >= 0)
      }
    }
})

test('a blow flows into the stance once, and nothing starts again when the rules let go', (t) => {
  for (const who of Object.keys(HOME))
    for (const [move, low] of [
      ['C', 0],
      ['dB', 1],
    ] as const)
      for (const df of [1, 0.5, 2]) {
        const { h, f, show } = recovery(t, who),
          way = HOME[who][move][low],
          total = f.d.moves[move].total
        assert.ok(way)
        const [at, melt, clock] = way
        f.input = low ? 8 : 0
        let left = null
        for (let n = df; n <= total; n += df) {
          const pose = show('attack', n, move, df)
          if (n - 1 < at) assert.equal(pose.name, move)
          else {
            left ??= { blend: h.anim.blend, key: h.anim.key }
            assert.equal(pose.name, low ? 'crouchIdle' : 'idle')
            assert.equal(h.anim.key, left.key)
            assert.equal(h.anim.blend, left.blend)
            assert.ok(Math.abs(h.clock - (clock + n - 1 - at)) < 1e-6)
          }
        }
        assert.ok(left)
        assert.equal(left.blend, melt)
        const age = h.anim.age
        show(low ? 'crouch' : 'idle', 1, null, df)
        assert.equal(h.anim.key, left.key)
        assert.equal(h.anim.age, age + df)
      }
})

test('a body on its way home stays on it when down is pressed or let go', (t) => {
  for (const who of Object.keys(HOME))
    for (const held of [0, 8]) {
      const { h, f, show } = recovery(t, who),
        { total } = f.d.moves.C,
        way = HOME[who].C[held ? 1 : 0]
      if (!way) continue
      f.input = held
      for (let n = 1; n <= way[0] + 1; n++) show('attack', n, 'C')
      assert.equal(h.anim.key, held ? 'crouch' : 'idle')
      for (let n = way[0] + 2, turn = 0; n <= total; n++) {
        f.input = ++turn % 2 ? 8 - held : held
        assert.notEqual(show('attack', n, 'C').name, 'C', `${who} goes back into the kick at ${n}`)
      }
    }
})

test('Mako settles from a hit straight into a crouch at either picture rate', (t) => {
  const { h, show } = recovery(t, 'mako')
  for (const idle of [[], [1], [1, 1]]) {
    show('hit', 16)
    for (const frame of idle) show('idle', frame, null, 0.5)
    show('crouch', 1, null, idle.length ? 0.5 : 2)
    assert.equal(h.anim.blend, 13)
    assert.equal(h.anim.age, idle.length ? 0.5 : 2)
  }
  show('hit', 16)
  show('idle')
  show('idle', 2)
  assert.equal(show('crouch').blend, 9)
  show('hit', 16)
  show('idle')
  h.seen = false
  assert.equal(show('crouch').blend, 9)
})

test('Vesper folds before the kick up and keeps moving through her first stride', (t) => {
  const { h, f, show } = recovery(t, 'vesper')
  show('down', 20)
  const pictures: number[] = []
  for (let i = 1; i <= 32; i++) {
    show('rise', i)
    pictures.push(h.anim.pic)
  }
  assert.ok(pictures.every((p, i) => !i || p >= pictures[i - 1]))
  assert.ok(pictures[3] - pictures[0] < 1 && lastItem(pictures) >= 48)
  show('idle')
  assert.equal(show('walk').blend, 11)
  assert.equal(h.anim.age, 1)
  h.fell = 'thrown'
  assert.equal(show('rise').name, 'riseFront')
  f.walkDir = -1
  assert.equal(show('walk').name, 'walkB')
})

test('only an immediate low kick skips the standing wind-up and it reaches the same contact picture', (t) => {
  const { h, show } = recovery(t, 'vesper')
  const contact = FIGHTERS.vesper.moves.dA.hits[0].from
  show('rise', 32)
  show('idle')
  show('attack', 1, 'dA')
  assert.equal(h.anim.pic, 15)
  assert.equal(h.anim.blend, contact)
  for (let i = 2; i <= contact + 1; i++) show('attack', i, 'dA')
  const kick = h.anim.clips.dA
  assert.equal(h.anim.pic, kick.map(contact))
  assert.equal(h.anim.pic, 17)
  show('attack', 16, 'dA')
  assert.equal(h.anim.pic, 30)
  show('idle')
  show('attack', 1, 'dA')
  assert.equal(h.anim.pic, kick.map(0))
})

test('Bram reaches the opening pose of the slam on time and pulls back on a miss', (t) => {
  const { h, show } = recovery(t, 'bram')
  const { at, total } = FIGHTERS.bram.moves.G
  assert.ok(at)
  const [grab] = at
  show('idle')
  for (let i = 1; i <= grab; i++) show('attack', i, 'G')
  const { anim } = h
  assert.equal(anim.clip.take, anim.take('a_slammer~'))
  assert.equal(anim.age, anim.blend)
  assert.ok(Math.abs(anim.pic - 134) < 0.5)
  assert.ok(anim.clip.turn)
  assert.ok(Math.abs(anim.clip.turn(anim.pic) - 163.3) < 0.1)
  for (let i = grab + 1; i <= total; i++) show('attack', i, 'G')
  assert.equal(anim.clip.name, 'idle')
  assert.equal(anim.age, anim.blend)
  show('idle')
  assert.ok(anim.age > anim.blend, 'returning control does not restart the stance')
  assert.equal(cue(SCORE.mako.G).take, 'grab_slam')
})

test('a chained kick and the jab after a low kick carry the raised foot through the full wind-up', (t) => {
  for (const [who, move] of [
    ['sable', 'B'],
    ['vesper', 'A'],
  ]) {
    const { h, f, show } = recovery(t, who)
    const hit = f.d.moves[move].hits[0].from
    for (const idle of [[], [1], [1, 1]]) {
      show('attack', move === 'B' ? 6 : 17, 'dA')
      for (const frame of idle) show('idle', frame, null, 0.5)
      const first = show('attack', 1, move)
      assert.equal(first.pic, move === 'B' ? 11 : 6)
      assert.equal(h.anim.age, 1)
      assert.equal(h.anim.blend, hit)
      for (let frame = 2; frame <= hit + 1; frame++) {
        const prev = h.anim.pic
        show('attack', frame, move)
        assert.ok(h.anim.pic >= prev)
      }
      assert.equal(h.anim.pic, h.anim.clips[move].map(hit))
      assert.ok(h.anim.age >= h.anim.blend)
    }
    show('attack', 17, 'dA')
    show('idle', 2)
    assert.equal(show('attack', 1, move).pic, undefined)
    show('attack', 17, 'dA')
    show('hit', 1)
    assert.equal(show('attack', 1, move).pic, undefined)
    show('attack', 17, 'dA')
    h.seen = false
    assert.equal(show('attack', 1, move).pic, undefined)
  }
})

test('the shared airborne knee starts tucked and meets the original strike on either side', (t) => {
  for (const who of ['wren', 'sable', 'vesper']) {
    const { h, f, show } = recovery(t, who)
    const hit = f.d.moves.jA.hits[0].from
    for (const face of [-1, 1]) {
      Object.assign(f, { face, jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
      show('jump', 3)
      for (let i = 0; i <= hit; i++) {
        show('attack', i + 1, 'jA')
        assert.equal(h.anim.pic, Math.max(2, h.anim.clips.jA.map(i)))
      }
      assert.equal(h.anim.blend, hit)
      assert.equal(h.anim.pic, 4.5)
      assert.equal(show('attack', 1, 'jB').pic, undefined)
    }
  }
})

test('hit stop never holds a partly blended knee when a display step skips take-off or contact', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  Object.assign(f, { jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
  show('squat', 4)
  show('attack', 2, 'jA', 2)
  assert.equal(h.anim.pic, 2)
  assert.equal(h.anim.age, 0)
  show('attack', 4, 'jA', 2)
  assert.equal(h.anim.age, 2)
  assert.ok(h.anim.age < h.anim.blend)
  for (let i = 0; i < 5; i++) {
    show('attack', 6, 'jA', 0)
    assert.equal(h.anim.age, h.anim.blend)
    assert.equal(h.anim.pic, 4.5)
  }
})

test('Wren folds out of the sweep without standing up for the rising kick', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  const strike = f.d.moves.dC.hits[0].from
  show('attack', 13, 'dB')
  for (let i = 0; i < strike; i++) {
    show('attack', i + 1, 'dC')
    assert.equal(h.anim.pic, Math.max(24, h.anim.clips.dC.map(i)))
  }
  show('attack', strike + 1, 'dC', 0)
  assert.equal(h.anim.pic, 29)
  assert.equal(h.anim.age, strike)
  show('attack', 13, 'dB', 1, 'bS')
  assert.equal(show('attack', 1, 'dC').pic, undefined)
  show('attack', 13, 'dB')
  show('hit', 3)
  assert.equal(show('attack', 1, 'dC').pic, undefined)
  const sable = recovery(t, 'sable')
  sable.show('attack', 13, 'dB')
  assert.equal(sable.show('attack', 1, 'dC').pic, undefined)
})

test('only the powered Compass following a heavy kick carries the turn into the hand plant', (t) => {
  const { h, f, show } = recovery(t, 'wren')
  const strike = f.d.moves['S+'].hits[0].from
  show('attack', 14, 'C')
  const pic = (t: number) => h.anim.clips.S.map(t)
  for (let i = 0; i < strike; i += 1.35) {
    const turn = show('attack', i + 1, 'S', 1, 'S+')
    assert.equal(turn.pic, pic((strike + i) / 2))
    assert.ok(Math.abs(turn.t - i) < 1e-9)
  }
  show('attack', strike + 1, 'S', 0, 'S+')
  assert.equal(h.anim.pic, pic(strike))
  assert.ok(h.anim.age >= h.anim.blend)
  show('attack', 14, 'C')
  assert.equal(show('attack', 1, 'S').pic, undefined)
  show('attack', 13, 'dB')
  assert.equal(show('attack', 1, 'S', 1, 'S+').pic, undefined)
  show('attack', 14, 'C')
  h.seen = false
  assert.equal(show('attack', 1, 'S', 1, 'S+').pic, undefined)
})

test('Sable pushes off the right boot without planting the attacking leg twice at 30 Hz', (t) => {
  const { h, f, show } = recovery(t, 'sable')
  for (const face of [-1, 1]) {
    Object.assign(f, { face, y: 0, prevY: 0 })
    show('attack', 10, 'dC', 0)
    assert.ok(show('squat', 2, null, 2).tuck)
    const planted = show('squat', 4, null, 2)
    assert.ok(planted.tuck)
    const anim = new Player(
      body,
      { t: danced(40, 1), up: danced(40, 1, () => 1) },
      {
        idle: { take: 't', loop: true },
        kick: { take: 'up' },
        squat: { take: 't' },
      },
    )
    anim.play({ name: 'kick', key: 'kick', t: 0 })
    anim.play({ ...planted, df: 2 })
    anim.play({ ...planted, df: 2 })
    assert.ok(Math.abs(anim.q[4 * thigh + 2]) > 0.1)
    assert.equal(anim.q[4 * joint(anim, 'RightUpLeg') + 2], 0)
    Object.assign(f, { jumpX: 1, vy: 4, y: 0.24, prevY: 0.18 })
    assert.ok(!show('attack', 1, 'jA', 2).tuck)
    show('attack', 3, 'jA', 2)
    show('attack', 5, 'jA', 2)
    show('attack', 6, 'jA', 0)
    assert.equal(h.anim.pic, 4.5)
    assert.ok(h.anim.age >= h.anim.blend)
    assert.ok(!show('squat', 2, null, 2).tuck)
    show('attack', 10, 'dC')
    assert.ok(!show('squat', 2).tuck)
    assert.ok(!show('squat', 4, null, 2).tuck)
  }
})
