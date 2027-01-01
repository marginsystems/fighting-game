import { compileFunction } from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import L from '../src/stage/layout.json' with { type: 'json' }
import { present } from './present.ts'
import { at, stageModel, meshOf } from './stage-model.ts'
import fire from '../src/stage/fire.json' with { type: 'json' }
import dust from '../src/stage/dust.json' with { type: 'json' }
import { flames, WIDE } from '../src/stage/flames.ts'
import { loadPicture, pictures, SAME } from '../src/stage/pictures.ts'
import { trackCode, parted } from '../src/stage/track.ts'
import { isRecord, isList, finite } from '../src/data.ts'
import { clamp, smooth } from '../src/math.ts'

function callable(value: unknown): value is (...args: unknown[]) => unknown {
  return typeof value === 'function'
}
function formula(...words: string[]) {
  const run: unknown = compileFunction(present(words.pop()), words)
  assert.ok(callable(run))
  return (...values: unknown[]) => {
    const result: unknown = run(...values)
    assert.ok(finite(result))
    return result
  }
}
function rowsOf(text: string) {
  const rows: unknown = JSON.parse(text)
  assert.ok(isList(rows))
  return rows.map((row) => {
    assert.ok(isList(row) && row.every(finite))
    return row
  })
}
function image(t: THREE.Texture) {
  const x: unknown = t.image
  assert.ok(isRecord(x) && finite(x.width) && finite(x.height))
  return x
}
test('stage: the flames are few, burn in the furnaces, on the moulds and in the fire barrel, and leave the middle free for the finisher', () => {
  const all = flames(L),
    F = L.furnace,
    a = (F.yaw * Math.PI) / 180
  assert.ok(all.length <= 60, `${all.length} flames`)
  for (const q of all) {
    const [x, , z] = q.at.map((v, i) => v - F.at[i]),
      fx = x * Math.cos(a) - z * Math.sin(a),
      fz = x * Math.sin(a) + z * Math.cos(a),
      home = Math.abs(fx) < 1.4 && fz < 0.5 && fz > -2.6,
      mould = L.moulds.x.some((m) => Math.hypot(q.at[0] - m, q.at[2] - L.moulds.z) < L.moulds.size[0] * 0.75),
      G = L.pits,
      pit = G.x.findIndex(
        (m, i) =>
          G.up[i] > 0 &&
          Math.abs(q.at[0] - m) < G.mouth[0] / 2 &&
          Math.abs(q.at[2] - G.z) < 0.3 &&
          q.at[1] > L.low + G.mouth[1] &&
          q.at[1] < L.low + G.mouth[1] + G.up[i] * (G.mouth[2] + G.mouth[3] - G.mouth[1]),
      )
    const barrel =
      Math.hypot(q.at[0] - L.barrel.at[0], q.at[2] - L.barrel.at[1]) < 0.15 &&
      q.at[1] > L.low + 0.5 &&
      q.at[1] < L.low + 0.85
    assert.ok(home || mould || pit >= 0 || barrel, `a flame at ${q.at.join(', ')}`)
    assert.ok(barrel || q.at[2] < -8.5 || q.at[2] > 12, 'far from the fighters')
  }
  assert.ok(all.filter((q) => q.calm > 0).length >= 8, 'there is always a fire')
  assert.ok(
    all.every((q) => q.calm === 0 || !(q.open || q.shut || q.door)),
    'what depends on the door burns only when it roars',
  )
  const index = readFileSync(new URL('../src/stage/index.ts', import.meta.url), 'utf8')
  for (const call of ['update(', 'reset(', 'dispose('])
    assert.ok(index.includes(`fire?.${call}`), `the stage passes ${call}) on to the fire`)
  for (const q of all.filter((q) => q.at[2] < 0 && q.kind === WIDE && q.z > -1.2 && q.z < 0.3 && Math.abs(q.x) < 0.8))
    assert.ok(q.roar * q.tall < 0.45, `the flame at ${q.x} stands in front of the fighters`)
})

test('stage: the book of flames has all its pictures', () => {
  const B = fire,
    b = readFileSync(at('tex/fire.webp')),
    rows = (cols: number) => Math.ceil(B.frames / cols),
    boxes: number[][] = []
  assert.deepEqual(
    [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff),
    B.size,
  )
  assert.ok(b.length < 1e6)
  for (const o of [B.wide, B.tongue]) {
    boxes.push(
      [o.at, o.cols * o.pic[0], rows(o.cols) * o.pic[1]],
      [o.moveAt, o.moveCols * o.movePic[0] * 2, rows(o.moveCols) * o.movePic[1]],
    )
    assert.ok(Math.abs(o.view[0] / o.view[1] - o.pic[0] / o.pic[1]) < 0.01, 'pictures are not squeezed')
    assert.ok(o.move > 0 && o.move < 0.5)
  }
  let y = 0
  for (const [top, wide, high] of boxes) {
    assert.equal(top, y)
    assert.ok(wide <= B.size[0])
    y += high
  }
  assert.equal(y, B.size[1])
})

test('stage: the book of dust and steam has all its pictures', () => {
  const B = dust,
    b = readFileSync(at('tex/dust.webp'))
  assert.deepEqual(
    [26, 28].map((k) => b.readUInt16LE(k) & 0x3fff),
    B.size,
  )
  assert.ok(b.length < 7e5, `${b.length} bytes`)
  assert.ok(Math.max(...B.size) <= 4096, 'every graphics card can hold it')
  let y = 0
  for (const o of [B.fall, B.steam]) {
    const [wide, high, move, n] = o.view
    assert.ok(Math.abs(wide / high - o.pic[0] / o.pic[1]) < 0.01, 'pictures are not squeezed')
    assert.ok(move > 0 && move < 0.5)
    for (const [[w, h, top, cols], many] of [
      [o.pic, n],
      [o.light, n * 2],
      [o.move, n * 2],
    ] as const) {
      assert.equal(top, y)
      assert.ok(w * cols <= B.size[0])
      assert.ok(many === n || cols % 2 === 0, 'both pictures of a moment stand in one row')
      y += Math.ceil(many / cols) * h
    }
  }
  assert.equal(y, B.size[1])
})

test('stage: inside the budget of 500,000 triangles and 24 MB', () => {
  const b = readFileSync(at('stage.glb')),
    json = stageModel(b)
  let tris = 0,
    behind = 0
  for (const m of json.meshes)
    for (const p of m.primitives) {
      const n = json.accessors[p.indices].count / 3
      if (/^static_pits/.test(m.name)) behind += n
      else tris += n
    }
  assert.ok(tris < 345000, `${tris} triangles without the crowd (130,000) and the pour (25,000)`)
  assert.ok(behind > 5000 && behind < 20000, `${behind} triangles behind the fight, which no fight camera draws`)
  const size = (dir: string): number =>
    readdirSync(at(dir), { withFileTypes: true }).reduce(
      (a, f) => a + (f.isDirectory() ? size(`${dir}${f.name}/`) : statSync(at(dir + f.name)).size),
      0,
    )
  assert.ok(size('./') < 24e6)
})

test('stage: pictures are unpacked beside the main thread, laid on the card at once and only there, and come back when the card was away', async () => {
  const was = [globalThis.fetch, globalThis.createImageBitmap, globalThis.ImageData, console.warn] as const,
    bits: { shut: boolean }[] = [],
    laid: [THREE.Texture, unknown, boolean, boolean][] = [],
    said: string[] = [],
    asked: Record<string, number> = {}
  let open = 0,
    most = 0
  const card = {
      domElement: new EventTarget(),
      initTexture(t: THREE.Texture) {
        assert.ok(!image(t).shut, 'an empty picture')
        laid.push([t, image(t).width, t.source.dataReady, t.flipY])
      },
    },
    rest = (ms: number) => new Promise<void>((go) => setTimeout(go, ms))
  Object.assign(globalThis, {
    ImageData: class {},
    fetch: (url: string) => {
      const n = (asked[url] = (asked[url] || 0) + 1)
      if (/shaky/.test(url) && n < 3) return Promise.reject(new Error('no connection'))
      return Promise.resolve({ ok: !/gone/.test(url), status: 404, blob: () => Promise.resolve({ url }) })
    },
    async createImageBitmap(from: { url?: string }, wish: ImageBitmapOptions) {
      const { premultiplyAlpha, colorSpaceConversion } = wish
      if (!from.url) return { close() {} }
      assert.deepEqual([premultiplyAlpha, colorSpaceConversion], ['none', 'none'], 'numbers as they are')
      most = Math.max(most, ++open)
      await rest(1)
      const b = {
        shut: false,
        width: 64,
        height: 32,
        close() {
          assert.ok(!b.shut)
          b.shut = true
          open--
        },
      }
      bits.push(b)
      return b
    },
  })
  console.warn = (...a) => said.push(a.join(' '))
  try {
    pictures(card)
    const names = [...Array.from({ length: 20 }, (_, i) => `p${i}.webp`), 'shaky.webp', 'gone_n.webp'],
      all = await Promise.all(names.map((n) => loadPicture(n, { srgb: n === 'p3.webp' })))
    assert.equal(laid.length, 21)
    assert.ok(laid.every(([, w, ready, flip]) => w === 64 && ready && !flip))
    assert.ok(most <= 6, `${most} unpacked pictures at the same time`)
    assert.ok(bits.every((b) => b.shut) && open === 0, 'nothing unpacked stays behind')
    assert.ok(
      all
        .slice(0, 21)
        .every((t) => image(t).width === 64 && image(t).height === 32 && !t.source.dataReady && t.version === 1),
    )
    assert.equal(all[3].colorSpace, THREE.SRGBColorSpace)
    const pixel = image(all[21]).data
    assert.ok(pixel instanceof Uint8Array)
    assert.deepEqual([...pixel], [128, 128, 255, 255], 'a missing relief is flat')
    assert.equal(said.length, 1)
    all[0].dispose()
    laid.length = 0
    card.domElement.dispatchEvent(new Event('webglcontextrestored'))
    await rest(60)
    assert.equal(laid.length, 20)
    assert.ok(!laid.some(([t]) => t === all[0]))
    assert.equal(open, 0)
    assert.ok(
      Object.values(asked).every((n, i) => n === (/shaky|gone/.test(Object.keys(asked)[i]) ? 3 : 1)),
      'no file is asked for again',
    )
    pictures(null)
    laid.length = 0
    card.domElement.dispatchEvent(new Event('webglcontextrestored'))
    await rest(20)
    assert.equal(laid.length, 0, 'over is over')
  } finally {
    ;[globalThis.fetch, globalThis.createImageBitmap, globalThis.ImageData, console.warn] = was
    pictures(null)
  }
})

test('stage: a picture with numbers in its fourth channel is loaded the way that keeps them in every browser', () => {
  const four = readdirSync(at('./'), { recursive: true, encoding: 'utf8' })
      .filter((f) => {
        if (!f.endsWith('.webp')) return false
        const b = readFileSync(at(f)),
          k = b.toString('latin1', 12, 16)
        return k === 'VP8X' ? b[20] & 16 : k === 'VP8L' ? b[24] & 16 : false
      })
      .map((f) => f.replaceAll('\\', '/'))
      .sort(),
    code = (f: string) => readFileSync(new URL(`../src/stage/${f}`, import.meta.url), 'utf8')
  assert.deepEqual(four, ['crowd_color.webp', 'crowd_mask.webp', 'tex/puffs.webp'])
  assert.match(code('crowd.ts'), /loadPicture\(`crowd_\$\{n\}\.webp`, \{[^}]*four: n !== 'normal'/)
  assert.match(code('air_puff.ts'), /loadPicture\('tex\/puffs\.webp', \{[^}]*four: true/)
})

test('light: what a corner tells a triangle stays between its corners, one dot at an edge must not outshine the hall', () => {
  const code = (f: string) =>
      readFileSync(new URL(`../src/stage/${f}`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''),
    steel = code('steel.ts'),
    glow = steel.slice(steel.indexOf('const GLOW'), steel.indexOf('export function envDefines')),
    molten = code('molten.ts'),
    hot = molten.slice(molten.indexOf('export function moltenMaterial')).split('fragmentShader:')[1]
  assert.deepEqual(glow.match(/\bvC\b[^;]*/g), ['vC', 'vC, 0., 1.)'], 'lamps and windows')
  assert.match(glow, /vec4 tone = clamp\(vC, 0\., 1\.\)/)
  assert.match(steel, /hot = clamp\(vC\.b, 0\., 1\.\), ember = max\(hot \*/)
  assert.match(steel, /col \*= min\(1\., 16\. \/ max/)
  assert.ok(!/ember = [^;]*vC/.test(steel))
  assert.equal(present(hot.match(/\bvHeat\b/g)).length, 2, 'glowing metal: told once, limited once')
  assert.match(hot, /clamp\(vHeat, 0\., 1\.2\)/)
  const frag = steel.slice(steel.indexOf('const FRAG'), steel.indexOf('const GLOW'))
  for (const v of ['vC', 'vA']) {
    const n = present(frag.match(new RegExp(`\\b${v}\\b`, 'g'))).length,
      held = present(frag.match(new RegExp(`clamp\\(${v}(\\.b)?, 0\\., 1\\.\\)`, 'g'))).length
    assert.equal(n, held + 1, `${v}: told once, then only within its limits`)
    assert.match(steel, new RegExp(`centroid varying \\w+ ${v}\\b`))
  }
})

test('light: the furnaces behind the fight have no edge in their light, and none of it reaches the people above the deck', () => {
  const G = L.pits,
    say = present(
      readFileSync(new URL('../src/stage/shade.ts', import.meta.url), 'utf8').match(/free = (smoothstep\([^;]+\));/),
    )[1]
  const read = formula('p', 'l', 'smoothstep', 'clamp', 'max', `return ${say}`),
    free = (m: number[], y: number, z: number) => read({ y, z }, { y: m[0] - y, z: m[1] - z }, smooth, clamp, Math.max)
  for (const m of [
    [0.5, G.z],
    [0.12, G.z],
    [G.rack[1], G.rack[2]],
  ]) {
    for (let y = -0.45; y < 5; y += 0.05)
      for (let z = 4; z < 14; z += 0.01) {
        const step = Math.abs(free(m, y, z + 0.01) - free(m, y, z))
        assert.ok(step < 0.1, `a step of ${step.toFixed(2)} at height ${y.toFixed(2)}, z ${z.toFixed(2)}`)
      }
    for (const [y, z] of [
      [-0.2, 11],
      [0.9, 8],
      [1.6, 12.8],
    ])
      assert.equal(free(m, y, z), 1, 'in front of the openings all of it arrives')
    for (const [y, z] of [
      [2.5, 12.6],
      [3.6, 13],
      [4, 12.2],
    ])
      assert.equal(free(m, y, z), 0, 'above the deck nothing does')
  }
})

test('stage: every surface finds its pictures, and no picture is loaded for nothing', () => {
  const dir = new URL('../src/stage/', import.meta.url),
    code = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => readFileSync(new URL(f, dir), 'utf8'))
      .join('\n'),
    rows = [...code.matchAll(/^ {2}(\w+): \{(?: tile: .*\},?.*$|\n {4}tile: [\s\S]*?^ {2}\})/gm)],
    own = rows.filter((r) => !/plain: true|pic: '/.test(r[0])).map((r) => r[1]),
    files = readdirSync(at('tex/'))
  assert.ok(own.length > 8 && own.includes('steel'))
  const wanted = new Set([...own, 'floor'].flatMap((n) => ['c', 'n', 'm'].map((k) => `${n}_${k}.webp`)))
  for (const m of code.matchAll(/tex\/(\w+\.webp)/g)) wanted.add(m[1])
  for (const from of rows.flatMap((r) => /pic: '(\w+)'/.exec(r[0])?.[1] ?? []))
    assert.ok(wanted.has(`${from}_c.webp`), from)
  assert.deepEqual(
    files.filter((f) => !wanted.has(f)),
    [],
    'nobody asks for these',
  )
  assert.deepEqual(
    [...wanted].filter((f) => !files.includes(f)),
    [],
    'these are missing',
  )
})

test('stage: the tram rails are as wide from far as from near, and their light is read from beside the bars that lay there for the bake', () => {
  const R = L.rails,
    code = trackCode(R),
    num = (n: string) =>
      present(code.match(new RegExp(`${n} = vec3\\(([^)]+)\\)`)))[1]
        .split(',')
        .map(Number)
  const cover = formula(
      'x',
      'w',
      'half_',
      'mid',
      'clamp',
      'abs',
      'min',
      `return ${present(code.match(/return (clamp\(\(half_[^;]+);/))[1]
        .replace(/vec3\((\d\.)\)/g, '$1')
        .replaceAll('p.x', 'x')}`,
    ),
    wide = [R.head, R.groove, R.lip],
    half = num('half_'),
    mid = num('mid')
  for (const w of [0.001, 0.01, 0.03, 0.08, 0.2])
    wide.forEach((want, k) => {
      let all = 0
      for (let x = R.x - 0.4; x < R.x + 0.4; x += 0.0005)
        all += cover(x, w, half[k], mid[k], clamp, Math.abs, Math.min) * 0.0005
      assert.ok(Math.abs(all / want - 1) < 0.02, `part ${k}, pixel ${w} m: ${all} of ${want}`)
    })
  const aside = formula(
      'x',
      'abs',
      'sign',
      present(code.match(/float aside\(float x\) \{([^}]+)\}/))[1].replace('float a', 'const a'),
    ),
    beside = (x: number) => aside(x, Math.abs, Math.sign),
    from = R.x - R.head / 2 - R.groove - R.lip,
    to = R.x + R.head / 2
  for (let x = -2; x < 2; x += 0.001) {
    const q = beside(x)
    assert.ok(Math.abs(q) < from || Math.abs(q) > to, `${x} reads the light at ${q}`)
    assert.ok(Math.abs(q - x) < 0.1 && q * x >= 0)
    if (Math.abs(x) < from - 0.03 || Math.abs(x) > to + 0.04) assert.equal(q, x)
  }
})

test('stage: every corner of the model knows which way it looks, one without a direction would be a black dot', async () => {
  const b = readFileSync(at('stage.glb')),
    names = stageModel(b)
      .nodes.filter((o) => o.mesh !== undefined)
      .map((o) => o.name)
  assert.ok(names.length > 90)
  for (const name of names) {
    const { corners, way } = await meshOf(name)
    let lost = 0
    for (const i of corners) if (Math.hypot(...way(i)) < 0.5) lost++
    assert.equal(lost, 0, `${name}: ${lost} corners without a direction`)
  }
})

test('stage: only plates at the height of the floor leave the mirrored picture, the walkway and the platform at the furnace stay in it', async () => {
  const { corners, where } = await meshOf('static__tread'),
    y = (i: number) => where(i)[1]
  const [low, rest] = parted(corners, y),
    high = rest.map(y)
  assert.equal(low.length + rest.length, corners.length)
  assert.ok(low.length >= 18, `${low.length / 3} triangles of bridge and decks`)
  assert.ok(low.every((i) => Math.abs(y(i)) < 0.05))
  assert.ok(
    high.some((h) => h > 2.1) && high.some((h) => h > 0.3 && h < 2),
    `heights ${[...new Set(high.map((h) => h.toFixed(2)))].sort().join(' ')}`,
  )
})

test('stage: slag lies under both grates, hot in some places and crusted in others, clear of the bars, and the steam comes out of the grates', async () => {
  const M = await meshOf('static__molten__dots'),
    numbers = (file: string, what: RegExp) =>
      rowsOf(
        present(
          readFileSync(new URL(file, import.meta.url), 'utf8')
            .replace(/\s+/g, '')
            .replace(/,(?=[\])])/g, '')
            .match(what),
        )[1]
          .replaceAll('(', '[')
          .replaceAll(')', ']')
          .replace(/-?\d*\.\d+/g, (x) => String(Number(x))),
      )
  const vents = numbers('../src/stage/air.ts', /constVENTS=(\[\[.+?\]\])/),
    grates = numbers('../tools/stage/hall.py', /GRATES=(\[\(.+?\)\])/)
  assert.equal(grates.length, 2)
  for (const [a, b, c, d] of grates) {
    const slag = Array.from({ length: M.count }, (_, i) => i).filter((i) => {
        const [x, y, z] = M.where(i)
        return x > a - 0.01 && x < b + 0.01 && z > c - 0.01 && z < d + 0.01 && y < 0.1
      }),
      heat = slag.map((i) => M.colour(i)[2] * 1.2)
    assert.ok(slag.length > 200, `${slag.length} points`)
    assert.ok(
      slag.every((i) => M.where(i)[1] < -0.02),
      'slag stands in the bars',
    )
    assert.ok(Math.max(...heat) < 1.02, `${Math.max(...heat)}: white slag outshines the fighters`)
    assert.ok(
      heat.filter((h) => h > 0.7).length > slag.length * 0.1 && heat.filter((h) => h < 0.35).length > slag.length * 0.1,
      'as hot everywhere as a lamp',
    )
    const steam = L.steam.filter(([x, , z]) => x > a && x < b && z > c - 0.1 && z < d + 0.1)
    assert.equal(steam.length, 1)
    for (const [o] of vents) {
      const x = steam[0][0] + o * Math.sign(steam[0][0])
      assert.ok(x > a + 0.1 && x < b - 0.1, `steam at ${x}, the grate goes from ${a} to ${b}`)
    }
  }
})

test('phones: every large picture of the stage is there once more, a quarter of its size, and no other one', () => {
  const wide = (b: Buffer) => {
    const k = b.toString('latin1', 12, 16)
    return k === 'VP8X'
      ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
      : k === 'VP8L'
        ? [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1]
        : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }
  const list = (dir: string) =>
      readdirSync(at(dir), { recursive: true, encoding: 'utf8' })
        .map((f) => f.replaceAll('\\', '/'))
        .filter((f) => f.endsWith('.webp'))
        .sort(),
    all = list('./')
  assert.deepEqual(
    list('../phone/'),
    all.filter((f) => !SAME.test(f)),
  )
  for (const f of all) {
    const [w, h] = wide(readFileSync(at(f)))
    if (SAME.test(f)) continue
    const [a, b] = wide(readFileSync(at('../phone/' + f)))
    assert.ok(
      a <= w / 2 && b <= Math.ceil(h / 2) && Math.max(a, b) <= 2048 && Math.max(a, b) >= 512,
      `${f}: ${w}x${h}, ${a}x${b}`,
    )
    assert.ok(Math.abs(a / b - w / h) < 0.01, f)
  }
})
