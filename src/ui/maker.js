// Who built the game: one quiet line on the title, in the corner under the menu. It is a plain link and never a way into the fight.
import { el } from './dom.js'

export const MAKER = 'https://mergestorm.ai/?utm_source=last-rites&utm_medium=game&utm_campaign=built-by'
export function createMaker() {
  const line = el('a.maker', { id: 'maker', href: MAKER, target: '_blank', rel: 'noopener' }, 'Built by Mergestorm')
  // Open Web Arcade runs games in a frame that may not open pages. Its own script does it for them
  line.addEventListener('click', (e) => { const site = globalThis.window?.OWA; if (typeof site?.open === 'function') { e.preventDefault(); site.open(MAKER) } })
  // the menu hears these keys everywhere on the page: on the line they belong to the line. Held down, they open one page, not many
  line.addEventListener('keydown', (e) => { if (!/^(Enter|NumpadEnter|Space)$/.test(e.code)) return; e.stopPropagation(); if (e.repeat || e.code === 'Space') e.preventDefault() })
  return line
}
