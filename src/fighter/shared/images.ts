import type { Texture } from 'three'
import type { BodyPart } from './load.ts'

export function disposeTexture(t: Texture | null | undefined, closed?: Set<ImageBitmap>): void {
  if (!t) return
  t.dispose()
  const image: unknown = t.image
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap && !closed?.has(image)) {
    closed?.add(image)
    image.close()
  }
}

export function flatImage(v: unknown): v is HTMLImageElement | ImageBitmap | HTMLCanvasElement | OffscreenCanvas {
  return (
    (typeof HTMLImageElement !== 'undefined' && v instanceof HTMLImageElement) ||
    (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) ||
    (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) ||
    (typeof OffscreenCanvas !== 'undefined' && v instanceof OffscreenCanvas)
  )
}

export async function shrink(
  parts: BodyPart[],
  limit: (part: BodyPart, channel: number, texture: Texture) => number | undefined,
): Promise<void> {
  const done = new Set<Texture>(),
    work: Promise<void>[] = []
  for (const part of parts) {
    const { map, normalMap, orm, mask } = part
    for (const [i, t] of [map, normalMap, orm, mask].entries()) {
      if (!t || done.has(t)) continue
      const image: unknown = t.image,
        most = limit(part, i, t)
      if (!most || !flatImage(image) || !image.width) continue
      done.add(t)
      const k = most / image.width
      if (k >= 1) continue
      work.push(
        createImageBitmap(image, {
          resizeWidth: most,
          resizeHeight: Math.max(1, Math.round(image.height * k)),
          resizeQuality: 'high',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        }).then((small) => {
          t.dispose()
          t.image = small
          t.needsUpdate = true
          if ('close' in image) image.close()
        }),
      )
    }
  }
  await Promise.all(work)
}
