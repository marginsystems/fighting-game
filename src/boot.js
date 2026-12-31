// The first lines that run: the loading picture is up at once, the game comes behind it.
import { createFirst } from './ui/first.js'
import './audio/heard.js'

const still = new URLSearchParams(location.search).has('still'), first = still ? null : createFirst(document.getElementById('first'))
const go = async () => { try { const { start } = await import('./main.js'); return await start(first) } catch (e) { console.error(e); first?.fail('The game did not load.', () => location.reload()); throw e } }
window.ready = go()
