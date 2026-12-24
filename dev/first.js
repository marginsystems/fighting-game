// The loading screen alone, in the order of the real page: picture, first.js, then everything else. The load is made up and slow.
//   ?time=5     seconds for all files        ?fail     one file does not arrive        ?bare     without a picture        ?hold     stays at a third
import { createFirst } from '../src/ui/first.js'

const q = new URLSearchParams(location.search), first = createFirst(document.getElementById('first')), wait = (ms) => new Promise((go) => setTimeout(go, ms)); window.first = first
const [{ paint }, THREE, { createUI }] = await Promise.all([import('./backdrop.js'), import('three'), import('../src/ui/index.js')])
const view = document.getElementById('view'), still = document.createElement('canvas'), W = innerWidth, H = innerHeight
// the live picture, and a stand-in for public/first/*.jpg: the same view
paint(view, W, H); if (!q.has('bare')) { paint(still, W, H); document.getElementById('first').style.backgroundImage = `url(${still.toDataURL('image/jpeg', .9)})` }
const ui = window.ui = createUI(document.getElementById('ui'), { onAction() {} }), manager = new THREE.LoadingManager(), files = 14, all = (+q.get('time') || 5) * 1000
first.count(manager, { files, to: .8 }); window.reports = 0; const old = manager.onProgress; manager.onProgress = (...a) => { reports++; old(...a) }
const load = async (i) => { manager.itemStart('file ' + i); if (q.has('hold') && i > 4) return new Promise(() => {}); await wait(all * ((i + 1) / files) ** 1.6); if (q.has('fail') && i === 8) { first.fail('A file did not arrive.', () => { window.again = (window.again || 0) + 1 }); return new Promise(() => {}) } manager.itemEnd('file ' + i) }
window.loaded = (async () => { await Promise.all(Array.from({ length: files }, (_, i) => load(i))); const t = performance.now(); await ui.warm(); window.warmed = performance.now() - t; first.at(1); await first.done(() => { window.begun = performance.now(); ui.title({ best: 7 }) }); window.gone = performance.now() })()
