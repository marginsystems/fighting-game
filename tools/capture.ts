import type { Browser } from 'playwright-core'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

export const addons = [
  'addons/environments/RoomEnvironment.js',
  'addons/libs/meshopt_decoder.module.js',
  'addons/loaders/GLTFLoader.js',
  'examples/jsm/environments/RoomEnvironment.js',
  'examples/jsm/geometries/RoundedBoxGeometry.js',
  'examples/jsm/libs/meshopt_decoder.module.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
].map((f) => 'three/' + f)

export async function launchFilm(executablePath?: string): Promise<Browser> {
  const box = process.env.MERGESTORM_BOX === '1' || process.platform === 'linux'
  if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
  return (await import('playwright-core')).chromium.launch({
    headless: true,
    channel: box ? 'chromium' : undefined,
    executablePath,
    args: [
      '--mute-audio',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--disable-dev-shm-usage',
      ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=metal']),
    ],
  })
}
export async function openCapture(opt: { size: string; vsync: number }, flags: string[] = []): Promise<Browser> {
  const win = process.platform === 'win32',
    box = process.platform === 'linux',
    [w, h] = opt.size.split('x').map(Number)
  if (box && existsSync('/tmp/fg/pw')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/tmp/fg/pw'
  const { chromium } = await import('playwright-core'),
    free = opt.vsync ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']
  return chromium.launch({
    headless: !win,
    channel: win ? 'chrome' : box ? 'chromium' : undefined,
    args: [
      '--mute-audio',
      '--hide-scrollbars',
      ...flags,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      `--window-size=${w + 40},${h + 140}`,
      '--window-position=0,0',
      ...free,
      ...(box ? ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
    ],
  })
}
interface Sheet {
  size: string
  cols: number
  small: number
  sheet: number
  every: number
}
export type Label = [file: string, caption: string]
export async function sheet(
  b: Browser,
  dir: string,
  labels: Label[],
  opt: Sheet,
  pattern: string,
  timeout?: number,
): Promise<void> {
  const [w, h] = opt.size.split('x').map(Number)
  const { readFileSync } = await import('node:fs'),
    pick = labels.filter((_, i) => i % opt.sheet === 0),
    ch = Math.round((opt.small * h) / w),
    page = await b.newPage({
      viewport: { width: opt.small * opt.cols, height: ch * Math.ceil(pick.length / opt.cols) },
    })
  try {
    await page.setContent(
      `<style>*{margin:0}body{display:grid;grid-template-columns:repeat(${opt.cols},${opt.small}px);background:#222}figure{position:relative;height:${ch}px}img{width:${opt.small}px;height:${ch}px;display:block}figcaption{position:absolute;left:3px;top:2px;font:600 11px monospace;color:#fff;background:#000a;padding:1px 4px}</style>` +
        pick
          .map(
            ([f, t]) =>
              `<figure><img src="data:image/jpeg;base64,${readFileSync(join(dir, f)).toString('base64')}"><figcaption>${t}</figcaption></figure>`,
          )
          .join(''),
    )
    await page.waitForTimeout(150)
    writeFileSync(join(dir, 'sheet.jpg'), await page.screenshot({ type: 'jpeg', quality: 86, timeout }))
  } finally {
    await page.close()
  }
  const f = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      String(60 / opt.every),
      '-pattern_type',
      'glob',
      '-i',
      join(dir, pattern),
      '-c:v',
      'libx264',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      join(dir, 'film.mp4'),
    ],
    { encoding: 'utf8' },
  )
  if (f.error || f.status) console.log('no film', f.stderr || f.error?.message)
}
