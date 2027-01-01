export function support(options: ImageBitmapOptions): () => boolean {
  let can: boolean | null = null
  return () =>
    (can ??=
      typeof createImageBitmap === 'function' &&
      Object.keys(options).every((wish) => {
        let read = false
        try {
          createImageBitmap(new ImageData(1, 1), {
            get [wish]() {
              read = true
              return undefined
            },
          })
            ?.then?.((bitmap) => bitmap.close())
            .catch(() => {})
        } catch {}
        return read
      }))
}

export const again = <T>(load: () => Promise<T>, times = 2): Promise<T> =>
  load().catch((e) => {
    if (!times) throw e
    return new Promise((go) => setTimeout(go, 300)).then(() => again(load, times - 1))
  })
