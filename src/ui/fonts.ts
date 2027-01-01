// @license Big Shoulders Display and Archivo, SIL Open Font Licence, see public/fonts.
const at = import.meta.env?.BASE_URL ?? './'
let all: Promise<void[]> | undefined
export const DISPLAY = '"LR Display"'
export function fonts(): Promise<void[]> {
  return (all ||= Promise.all(
    (
      [
        ['LR Display', 'big-shoulders-display.woff2', { weight: '100 900' }],
        ['LR Text', 'archivo.woff2', { weight: '100 900', stretch: '62% 125%' }],
      ] as const
    ).map(async ([name, file, o]) => {
      const f = new FontFace(name, `url(${at}fonts/${file}) format("woff2")`, { ...o, display: 'block' })
      document.fonts.add(f)
      await f.load().catch((error: unknown) => console.warn('font', file, error))
    }),
  ))
}
