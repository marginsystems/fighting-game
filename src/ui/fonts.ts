// @ts-nocheck
// The two typefaces, both under the SIL Open Font Licence, served from public/fonts: Big Shoulders Display (strong, narrow) and Archivo (quiet text).
const at = import.meta.env?.BASE_URL ?? './'
let all
export const DISPLAY = '"LR Display"',
  TEXT = '"LR Text"'
export function fonts() {
  return (all ||= Promise.all(
    [
      ['LR Display', 'big-shoulders-display.woff2', { weight: '100 900' }],
      ['LR Text', 'archivo.woff2', { weight: '100 900', stretch: '62% 125%' }],
    ].map(async ([name, file, o]) => {
      const f = new FontFace(name, `url(${at}fonts/${file}) format("woff2")`, { ...o, display: 'block' })
      document.fonts.add(f)
      await f.load().catch((e) => console.warn('font', file, e.message))
    }),
  ))
}
