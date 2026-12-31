// The first thing one sees: the game's own picture and a thin line of real progress, until the live picture stands behind it. No imports, so it is there before everything else.
//   first = createFirst(element)       first.at(share)   work done, 0 to 1, never back       first.count(manager, { files, to })   the files of a THREE.LoadingManager
//   first.tell(lines)   what is worth knowing while one waits: each line is a list of nodes. It stands above the progress line and goes with it
//   first.done(begin)   the line ends, begin() is called, the picture fades and goes         first.fail(text, again)   something did not arrive
// Every movement is a spring that is worked out ahead and handed to the browser, so line and fade go on while the page is busy unpacking.
const at = import.meta.env?.BASE_URL ?? './', CSS = `.f-page{position:fixed;inset:0;z-index:9;background:#1b1b1c url(${at}first/wide.jpg) center/cover;font:560 16px/1.3 "LR Text",system-ui,sans-serif;color:#f1f0ed;text-shadow:0 1px 3px #000}
@media(orientation:portrait){.f-page{background-image:url(${at}first/tall.jpg)}}
.f-page>div{position:absolute;left:0;right:0;margin:auto;bottom:calc(8% + env(safe-area-inset-bottom))}
.f-rail{width:clamp(150px,22vw,420px);height:2px;background:rgba(8,8,8,.55);overflow:hidden}.f-rail i{display:block;height:100%;transform:scaleX(0);transform-origin:0 0;background:linear-gradient(90deg,#ebe9e5 72%,#ffb968)}
.f-page>.f-tell{bottom:calc(8% + 1.1em + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;justify-content:center;gap:.5em 2em;max-width:94%;font-size:clamp(13px,7px + 1.3vw,22px);opacity:0}.f-tell>span{display:flex;align-items:center;gap:.28em;white-space:pre}.f-tell .key{margin:0;background:rgba(10,10,10,.68)}
.f-say{display:flex;align-items:center;justify-content:center;gap:14px;opacity:0;visibility:hidden}.f-say b{flex:none;padding:5px 11px;border-radius:2px;background:#ebe9e5;color:#0d0d0c;text-shadow:none;cursor:pointer;outline:none}`
const SHARES = Array.from({ length: 80 }, (_, i) => (i / 79) ** 3), fall = (w, t) => (1 + w * t) * Math.exp(-w * t)
// from: the moment it counts from, otherwise from the first picture that shows it
const run = (e, seconds, look, from) => { const old = e.run; e.run = e.animate(SHARES.map((s) => ({ offset: s, ...look(s * seconds) })), { duration: seconds * 1000, fill: 'forwards' }); if (from != null) e.run.startTime = from; old?.cancel(); return e.run }

const make = (tag, cls, to) => { const e = document.createElement(tag); if (cls) e.className = cls; to.append(e); return e }
let dressed = false; const dress = () => { if (!dressed) make('style', '', document.head).textContent = CSS; dressed = true }

// the same picture comes over the game before the page is loaded again, so the next page begins with what already stands there
export function cover() { dress(); const el = make('div', 'f-page', document.body); el.style.opacity = 0; make('i', '', make('div', 'f-rail', el)); return new Promise((over) => { run(el, .9, (t) => ({ opacity: 1 - fall(8, t) })).onfinish = over }) }

export function createFirst(el) {
  el ||= make('div', '', document.body); el.classList.add('f-page')
  dress(); const rail = make('div', 'f-rail', el), line = make('i', '', rail), told = make('div', 'f-tell', el), word = make('div', 'f-say', el), calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  rail.setAttribute('role', 'progressbar'); rail.setAttribute('aria-label', 'Loading'); word.setAttribute('role', 'alert'); told.setAttribute('role', 'status')
  let goal = 0, since = 0, place = () => 0, due = false, end = false, bad = false
  // from where the line is, as fast as it is, to the goal. Then it creeps on, slower and slower, towards a point it does not reach
  const go = () => {
    due = false; const now = document.timeline.currentTime ?? 0, t = (now - since) / 1000, w = end ? 13 : 5, x = place(t), v = Math.max(0, (place(t + .001) - x) * 1000), to = Math.min(1, Math.max(goal, x + v / w)), more = end || calm ? 0 : (1 - to) * .6, a = x - to, b = v - more / 12 + w * a
    place = (s) => Math.min(1, to + (a + b * s) * Math.exp(-w * s) + more * s / (12 + s)); since = now; run(line, 90, (s) => ({ transform: `scaleX(${place(s).toFixed(5)})` }), now).onfinish = () => end || go()          // nothing was heard for so long: on from here
  }
  const say = (on) => { if (on === bad) return; bad = on; word.style.visibility = 'visible'; for (const [e, to] of [[word, on], [rail, !on], [told, !on && !!told.firstChild]]) run(e, .8, (t) => ({ opacity: to ? 1 - fall(12, t) : fall(12, t) })).onfinish = () => { if (!bad) word.style.visibility = '' } }
  const first = {
    at(share) { if (end || !(share > goal)) return; goal = Math.min(1, share); rail.setAttribute('aria-valuenow', Math.round(goal * 100)); if (!due) { due = true; queueMicrotask(go) } },
    // files: at least so many will come, so the first one alone is not all of it. to: the share that is reached with the last one
    count(manager, { files = 1, to = 1 } = {}) { const from = goal, old = manager.onProgress; manager.onProgress = (url, n, all) => { first.at(from + (to - from) * n / Math.max(n, all, files)); old?.(url, n, all) } },
    tell(lines) { if (end || !lines.length) return; for (const nodes of lines) make('span', '', told).append(...nodes); if (!bad) run(told, .8, (t) => ({ opacity: 1 - fall(8, t) })) },
    fail(text, again) {
      word.textContent = ''; make('span', '', word).textContent = text; say(true); if (!again) return
      const b = make('b', '', word), press = () => { say(false); again() }; b.textContent = 'Try again'; b.setAttribute('role', 'button'); b.tabIndex = 0; b.onclick = press; b.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); press() } }; b.focus()
    },
    done: (begin) => new Promise((over) => {
      goal = 1; end = true; go()
      setTimeout(() => { begin?.(); el.style.pointerEvents = 'none'; run(el, 2, (t) => ({ opacity: fall(4.2, t) })).onfinish = () => { el.remove(); over() } }, 680)
    }),
  }
  go(); return first
}
