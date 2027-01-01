import type { Cut } from '../dev/trailer.ts'
import { finite, isList, isRecord } from '../src/data.ts'
interface Piece {
  name: string
  len: number
  cuts: Cut[]
}
function isPiece(value: unknown): value is Piece {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    finite(value.len) &&
    isList(value.cuts) &&
    value.cuts.every((row) => isList(row) && row.length === 2 && row.every(finite))
  )
}
import { parseOptions } from './options.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2),
  out = resolve(args[0]),
  opt = { only: '', sheet: 0, sharp: 1.5, join: '', url: 'http://localhost:5251/index.html?still&muted&demo&go=fight' }
parseOptions(args.slice(1), opt)
mkdirSync(out, { recursive: true })
const every = +opt.sheet,
  RATE = 48000,
  LIST = join(out, 'pieces.json')
const FIT =
    'scale=1920:1080:flags=lanczos:in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p',
  TAGS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
if (opt.join) {
  const pieces: unknown = JSON.parse(readFileSync(LIST, 'utf8'))
  if (!isList(pieces) || !pieces.every(isPiece)) throw new Error('Invalid trailer list')
  glue(resolve(opt.join), pieces)
  process.exit()
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-automation',
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--mute-audio',
    '--force-color-profile=srgb',
    '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
try {
  await capture()
} finally {
  await browser.close()
}

async function capture() {
  const session = await browser.newBrowserCDPSession()
  const { arguments: flags } = await session.send('Browser.getBrowserCommandLine')
  if (!flags.includes('--mute-audio') || !new URL(opt.url).searchParams.has('muted')) {
    throw new Error('Trailer capture requires a muted browser and a muted game.')
  }
  const page = await browser.newPage(
    every || opt.only === 'music'
      ? { viewport: { width: 960, height: 540 } }
      : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +opt.sharp },
  )
  page.on('pageerror', (e) => console.log('page', String(e).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text().slice(0, 300))
  })
  const open = async () => {
    await page.goto(opt.url)
    await page.waitForFunction(() => window.game && window.world && window.ready, null, { timeout: 120000 })
    await page.evaluate(async (path) => {
      await window.ready
      if (!window.sound.muted || window.sound.context) throw new Error('Expected offline sound only')
      await import(path)
    }, '/dev/trailer.ts')
  }
  await open()
  const all = await page.evaluate(() =>
      window.trailer.ORDER.map((name) => ({
        name,
        len: window.trailer.PIECES[name].len,
        cuts: window.trailer.PIECES[name].cuts || [[0, window.trailer.PIECES[name].len]],
      })),
    ),
    names = opt.only ? opt.only.split(',') : [...all.map((p) => p.name), 'music']
  if (names.some((n) => n !== 'music') && (await page.evaluate(() => window.game.free)))
    throw new Error('Trailer capture needs the recorded cast. See docs/MOCAP.md.')
  writeFileSync(LIST, JSON.stringify(all))

  const camera = (file: string) => {
    const f = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '60',
        '-c:v',
        'mjpeg',
        '-i',
        '-',
        '-vf',
        FIT,
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '12',
        ...TAGS,
        file,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    let problem: Error | undefined
    const stopped = new Promise<number | null>((resolve) => {
      f.on('error', (error) => {
        problem = error
      })
      f.stdin.on('error', (error) => {
        problem = error
      })
      f.on('close', resolve)
    })
    return {
      async put(b: Buffer) {
        if (problem) throw problem
        await new Promise<void>((resolve, reject) => {
          f.stdin.write(b, (error) => {
            if (error) reject(error)
            else resolve()
          })
        })
      },
      async end() {
        f.stdin.end()
        const code = await stopped
        if (problem) throw problem
        if (code !== 0) throw new Error('Movie encoder exited with ' + code)
      },
    }
  }
  async function film(name: string) {
    if (name === 'music') {
      if (!every)
        writeFileSync(
          join(out, 'music.wav'),
          Buffer.from(
            await page.evaluate(async (path) => {
              const music: unknown = await import(path)
              const callable = (value: unknown): value is () => unknown => typeof value === 'function'
              if (!music || typeof music !== 'object' || !('score' in music) || !callable(music.score))
                throw new Error('Missing soundtrack')
              const data: unknown = await music.score()
              if (typeof data !== 'string') throw new Error('No rendered audio')
              return data
            }, '/dev/trailer_music.ts'),
            'base64',
          ),
        )
      return
    }
    await open()
    const t0 = Date.now(),
      n = await page.evaluate((x) => window.trailer.begin(x), name),
      reel = every ? null : camera(join(out, `${name}.mp4`))
    let i = 0,
      cut = 0
    try {
      for (;;) {
        if (await page.evaluate(() => window.trailer.next())) {
          if (!every)
            writeFileSync(
              join(out, `${name}-${cut}.wav`),
              Buffer.from(await page.evaluate(() => window.trailer.heard()), 'base64'),
            )
          cut++
          if (!(await page.evaluate(() => window.trailer.jump()))) break
          continue
        }
        if (reel) await reel.put(await page.screenshot({ type: 'jpeg', quality: 97 }))
        else if (i % every === 0)
          writeFileSync(
            join(out, `${name}-${String(i).padStart(4, '0')}.jpg`),
            await page.screenshot({ type: 'jpeg', quality: 80 }),
          )
        i++
      }
    } finally {
      await reel?.end()
    }
    console.log(`${name}: ${i} of ${n} pictures, ${cut} cuts, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }

  for (const name of names) await film(name)
}

function ffmpeg(...a: string[]) {
  const r = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-y', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(r.stderr.slice(-1500))
  return r.stderr
}
function glue(file: string, all: Piece[]) {
  const music = join(out, 'music.wav'),
    mix = join(out, 'mix.wav'),
    list = join(out, 'pieces.txt')
  writeFileSync(list, all.map((p) => `file '${join(out, `${p.name}.mp4`)}'`).join('\n'))
  const sounds: { f: string; at: number; len: number }[] = []
  let at = 0
  for (const p of all) {
    let t = at
    p.cuts.forEach(([a, b], i) => {
      const f = join(out, `${p.name}-${i}.wav`)
      if (existsSync(f)) sounds.push({ f, at: t / 60, len: (b - a) / 60 })
      t += b - a
    })
    at += p.len
  }
  const parts = sounds.map(
      (s, i) => `[${i + 1}:a]afade=t=out:st=${s.len.toFixed(4)}:d=0.5,adelay=${Math.round(s.at * RATE)}S:all=1[s${i}]`,
    ),
    sum = `${sounds.map((_, i) => `[s${i}]`).join('')}amix=inputs=${sounds.length}:normalize=0,apad=whole_dur=${at / 60},asplit[fx][key]`
  ffmpeg(
    '-i',
    music,
    ...sounds.flatMap((s) => ['-i', s.f]),
    '-filter_complex',
    [
      ...parts,
      sum,
      '[0:a][key]sidechaincompress=threshold=0.11:ratio=2.5:attack=4:release=160[song]',
      '[song][fx]amix=inputs=2:normalize=0[out]',
    ].join(';'),
    '-map',
    '[out]',
    '-t',
    String(at / 60),
    '-c:a',
    'pcm_f32le',
    '-ar',
    String(RATE),
    mix,
  )
  const response = ffmpeg('-i', mix, '-af', 'loudnorm=I=-14:TP=-1:print_format=json', '-f', 'null', '-').match(
    /\{[^{}]*"input_i"[^{}]*\}/,
  )?.[0]
  if (!response) throw new Error('No loudness report from ffmpeg')
  const loud: unknown = JSON.parse(response)
  if (!isRecord(loud) || !finite(Number(loud.input_i)) || !finite(Number(loud.input_tp)))
    throw new Error('Invalid loudness report')
  const up = -14 - Number(loud.input_i)
  console.log(`mix ${Number(loud.input_i)} LUFS, peak ${Number(loud.input_tp)} dB, ${up.toFixed(1)} dB more`)
  ffmpeg(
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-i',
    mix,
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-af',
    `volume=${up.toFixed(2)}dB,alimiter=limit=0.88:attack=2:release=60:level=disabled,afade=t=out:st=${(at / 60 - 0.35).toFixed(3)}:d=0.35`,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '17',
    '-maxrate',
    '24M',
    '-bufsize',
    '48M',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '60',
    ...TAGS,
    '-c:a',
    'aac',
    '-b:a',
    '320k',
    '-movflags',
    '+faststart',
    file,
  )
  console.log(
    ffmpeg('-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-')
      .split('\n')
      .filter((l) => /I:|Peak:|LRA:/.test(l))
      .slice(-3)
      .join(' '),
  )
}
