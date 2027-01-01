// @ts-nocheck
import { el } from './dom.ts'

export const MAKER = 'https://mergestorm.ai/?utm_source=last-rites&utm_medium=game&utm_campaign=built-by'
export function createMaker() {
  const line = el('a.maker', { id: 'maker', href: MAKER, target: '_blank', rel: 'noopener' }, 'Built by Mergestorm')
  line.addEventListener('click', (e) => {
    const site = globalThis.window?.OWA
    if (typeof site?.open === 'function') {
      e.preventDefault()
      site.open(MAKER)
    }
  })
  line.addEventListener('keydown', (e) => {
    if (!/^(Enter|NumpadEnter|Space)$/.test(e.code)) return
    e.stopPropagation()
    if (e.repeat || e.code === 'Space') e.preventDefault()
  })
  return line
}
