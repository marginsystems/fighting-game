import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createMaker } from '../src/ui/maker.ts'

const LINK = 'https://mergestorm.ai/?utm_source=last-rites&utm_medium=game&utm_campaign=built-by'
interface KeyEvent {
  code?: string
  repeat?: boolean
  preventDefault(): void
  stopPropagation(): void
}
function page(OWA?: { open?(url: string): void }) {
  const heard: Record<string, (e: KeyEvent) => void> = {},
    attrs: Record<string, string> = {},
    line = {
      text: '',
      set: attrs,
      tag: '',
      append(t: string) {
        this.text += t
      },
      setAttribute(k: string, v: string) {
        this.set[k] = v
      },
      addEventListener(name: string, fn: (e: KeyEvent) => void) {
        heard[name] = fn
      },
    }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: (tag: string) => Object.assign(line, { tag }) },
  })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { OWA } })
  createMaker()
  return {
    line,
    send(name: string, data: Partial<KeyEvent> = {}) {
      const e = {
        kept: false,
        stopped: false,
        preventDefault() {
          e.kept = true
        },
        stopPropagation() {
          e.stopped = true
        },
        ...data,
      }
      heard[name](e)
      return e
    },
  }
}
test.afterEach(() => {
  Reflect.deleteProperty(globalThis, 'document')
  Reflect.deleteProperty(globalThis, 'window')
})

test('the credit names Mergestorm and links to it in a new tab', () => {
  const { line } = page()
  assert.equal(line.tag, 'a')
  assert.equal(line.text, 'Built by Mergestorm')
  assert.deepEqual(line.set, { id: 'maker', href: LINK, target: '_blank', rel: 'noopener' })
})
test('the credit stands on the title and is out of reach as soon as the title leaves', () => {
  const code = readFileSync(new URL('../src/ui/screens.ts', import.meta.url), 'utf8'),
    from = code.indexOf('maker = createMaker()'),
    title = code.slice(code.lastIndexOf('\n  const ', from), code.indexOf('\n  const ', from)).replace(/\s+/g, ' ')
  assert.match(title, /maker = createMaker\(\)/)
  assert.match(title, /s\.box\.append\([^;]*, maker\)/)
  assert.match(title, /s\.put\(maker/)
  assert.match(title, /s\.came = \(\) => \{ maker\.inert = false/)
  assert.match(title, /s\.went = \(\) => \{ maker\.inert = true/)
})
test('on Open Web Arcade the site opens the link, everywhere else the browser does', () => {
  const opened: string[] = [],
    there = page({ open: (url) => opened.push(url) })
  assert.ok(there.send('click').kept)
  assert.deepEqual(opened, [LINK])
  for (const site of [undefined, {}]) assert.ok(!page(site).send('click').kept)
})
test('Enter and Space on the credit never reach the menu, all other keys do', () => {
  const target = page(),
    send = target.send.bind(target)
  for (const code of ['Enter', 'NumpadEnter']) {
    const e = send('keydown', { code })
    assert.ok(e.stopped && !e.kept, 'the browser follows the link')
    assert.ok(send('keydown', { code, repeat: true }).kept, 'once')
  }
  const e = send('keydown', { code: 'Space' })
  assert.ok(e.stopped && e.kept)
  for (const code of ['Tab', 'KeyS', 'ArrowDown']) assert.ok(!send('keydown', { code }).stopped)
})
